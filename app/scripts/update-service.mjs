import http from 'node:http'
import https from 'node:https'
import { spawn } from 'node:child_process'
import {
  createReadStream,
  createWriteStream,
  existsSync,
  readFileSync
} from 'node:fs'
import {
  mkdir,
  mkdtemp,
  rm,
  stat
} from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const HOST = '127.0.0.1'
const PORT = 4180
const ALLOWED_ORIGINS = new Set([
  'http://127.0.0.1:5188',
  'http://localhost:5188',
  'http://127.0.0.1:5180',
  'http://localhost:5180',
  'http://127.0.0.1:5175',
  'http://localhost:5175',
  'http://127.0.0.1:5173',
  'http://localhost:5173'
])

const MAX_UPLOAD_SIZE = 100 * 1024 * 1024
const DEFAULT_GITHUB_REPO = 'kyrograpix/jkr-laundry-pos'

const SERVICE_DIR = path.dirname(fileURLToPath(import.meta.url))
const rawArg = String(process.argv[2] || '').replace(/^[\s"'']+|[\s"'']+$/g, '')
const PORTABLE_ROOT = path.resolve(rawArg || path.join(SERVICE_DIR, '..'))
const TEMP_ROOT = path.join(PORTABLE_ROOT, 'Temp')
const VALIDATOR = path.join(SERVICE_DIR, 'validate-portable-update.ps1')
const RESTORE_SCRIPT = path.join(SERVICE_DIR, 'restore-portable-update.ps1')
const EXPORT_SCRIPT = path.join(SERVICE_DIR, 'export-portable-update.ps1')

let updateInProgress = false

function getCurrentInstalledVersion() {
  try {
    const manifestPath = path.join(PORTABLE_ROOT, 'dist', 'portable-manifest.json')
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
      if (manifest?.appVersion) return String(manifest.appVersion).trim()
    }
    const devPkgPath = path.join(PORTABLE_ROOT, '..', 'KYROGRAPIX POS DEVELOPMENT', 'package.json')
    if (existsSync(devPkgPath)) {
      const pkg = JSON.parse(readFileSync(devPkgPath, 'utf8'))
      if (pkg?.version) return String(pkg.version).trim()
    }
  } catch {}
  return '4.2.0'
}

function compareSemver(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0)
  const pb = String(b || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0)
    if (diff !== 0) return diff > 0 ? 1 : -1
  }
  return 0
}

function sendJson(res, status, data) {
  if (res.headersSent || res.destroyed) return
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  res.end(JSON.stringify(data))
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 64 * 1024) throw new Error('Request payload too large.')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function fetchJsonHttps(urlString, redirects = 0) {
  if (redirects > 5) return Promise.reject(new Error('Too many redirects.'))
  return new Promise((resolve, reject) => {
    const req = https.get(urlString, {
      headers: {
        'User-Agent': 'KYRO-GRAPIX-POS-Updater/4.2.0',
        'Accept': 'application/vnd.github+json'
      }
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume()
        resolve(fetchJsonHttps(res.headers.location, redirects + 1))
        return
      }
      let raw = ''
      res.setEncoding('utf8')
      res.on('data', d => { raw += d })
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          let msg = `GitHub API returned HTTP ${res.statusCode}`
          try {
            const parsed = JSON.parse(raw)
            if (parsed?.message) msg += `: ${parsed.message}`
          } catch {}
          reject(new Error(msg))
          return
        }
        try {
          resolve(JSON.parse(raw))
        } catch (err) {
          reject(new Error('Invalid JSON response from update server.'))
        }
      })
    })
    req.setTimeout(15000, () => {
      req.destroy(new Error('Connection timed out while checking for updates.'))
    })
    req.on('error', reject)
  })
}

function downloadFileHttps(urlString, destPath, redirects = 0) {
  if (redirects > 5) return Promise.reject(new Error('Too many download redirects.'))
  const parsedUrl = new URL(urlString)
  if (parsedUrl.protocol !== 'https:') {
    return Promise.reject(new Error('Only HTTPS update URLs are allowed.'))
  }
  return new Promise((resolve, reject) => {
    const req = https.get(urlString, {
      headers: {
        'User-Agent': 'KYRO-GRAPIX-POS-Updater/4.2.0',
        'Accept': 'application/octet-stream'
      }
    }, async res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume()
        resolve(downloadFileHttps(res.headers.location, destPath, redirects + 1))
        return
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume()
        reject(new Error(`Failed to download update package (HTTP ${res.statusCode}).`))
        return
      }
      let downloaded = 0
      const limiter = new Transform({
        transform(chunk, encoding, callback) {
          downloaded += chunk.length
          if (downloaded > MAX_UPLOAD_SIZE) {
            callback(new Error('Downloaded ZIP exceeds 100 MB limit.'))
            return
          }
          callback(null, chunk)
        }
      })
      try {
        await pipeline(res, limiter, createWriteStream(destPath, { flags: 'wx' }))
        if (downloaded === 0) {
          reject(new Error('Downloaded ZIP file is empty.'))
          return
        }
        resolve(downloaded)
      } catch (err) {
        reject(err)
      }
    })
    req.setTimeout(60000, () => {
      req.destroy(new Error('Update download timed out.'))
    })
    req.on('error', reject)
  })
}

function runPowerShell(scriptPath, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      scriptPath,
      ...args
    ], {
      cwd: PORTABLE_ROOT,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })

    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', data => { stdout += data })
    child.stderr.on('data', data => { stderr += data })
    child.on('error', reject)
    child.on('close', code => resolve({ code, stdout, stderr }))
  })
}

async function receiveZip(req, zipPath) {
  const declaredLength = Number(req.headers['content-length'] || 0)
  if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_SIZE) {
    throw new Error('Update ZIP exceeds the 100 MB upload limit.')
  }
  let received = 0
  const limiter = new Transform({
    transform(chunk, encoding, callback) {
      received += chunk.length
      if (received > MAX_UPLOAD_SIZE) {
        callback(new Error('Update ZIP exceeds the 100 MB upload limit.'))
        return
      }
      callback(null, chunk)
    }
  })
  await pipeline(req, limiter, createWriteStream(zipPath, { flags: 'wx' }))
  if (received === 0) throw new Error('The uploaded ZIP file is empty.')
}

async function handleOtaCheck(req, res) {
  try {
    const body = await readJsonBody(req)
    const repo = String(body?.repo || DEFAULT_GITHUB_REPO).trim()
    if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) {
      sendJson(res, 400, { success: false, message: 'Invalid GitHub repository format. Use owner/repo.' })
      return
    }

    const release = await fetchJsonHttps(`https://api.github.com/repos/${repo}/releases/latest`)
    const latestVersion = String(release?.tag_name || release?.name || '').replace(/^v/i, '').trim()
    if (!latestVersion) {
      throw new Error('Latest GitHub release does not contain a valid version tag.')
    }

    const assets = Array.isArray(release?.assets) ? release.assets : []
    const zipAsset = assets.find(a =>
      typeof a?.name === 'string' &&
      a.name.toLowerCase().endsWith('.zip') &&
      a.name.toUpperCase().includes('JKR_LAUNDRY_POS_UPDATE')
    ) || assets.find(a => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.zip'))

    if (!zipAsset || !zipAsset.browser_download_url) {
      throw new Error(`No .zip update asset attached to release v${latestVersion}.`)
    }

    const currentVersion = getCurrentInstalledVersion()
    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0

    sendJson(res, 200, {
      success: true,
      repo,
      currentVersion,
      latestVersion,
      updateAvailable,
      assetName: zipAsset.name,
      assetSize: zipAsset.size || 0,
      downloadUrl: zipAsset.browser_download_url,
      releaseNotes: String(release?.body || '').trim(),
      publishedAt: release?.published_at || ''
    })
  } catch (error) {
    console.error('OTA CHECK ERROR:', error.message)
    sendJson(res, 502, {
      success: false,
      message: error.message || 'Failed to check online updates.'
    })
  }
}

async function handleOtaInstall(req, res) {
  if (updateInProgress) {
    sendJson(res, 409, { success: false, message: 'Another update operation is already running.' })
    return
  }

  updateInProgress = true
  let otaFolder = null

  try {
    const body = await readJsonBody(req)
    const downloadUrl = String(body?.downloadUrl || '').trim()
    if (!downloadUrl || !downloadUrl.startsWith('https://')) {
      throw new Error('Invalid or missing HTTPS download URL.')
    }

    if (!existsSync(VALIDATOR) || !existsSync(RESTORE_SCRIPT)) {
      throw new Error('Update service scripts are missing.')
    }

    await mkdir(TEMP_ROOT, { recursive: true })
    otaFolder = await mkdtemp(path.join(TEMP_ROOT, 'OTA_'))
    const zipPath = path.join(otaFolder, 'ota-update.zip')

    await downloadFileHttps(downloadUrl, zipPath)

    const validation = await runPowerShell(VALIDATOR, ['-ZipPath', zipPath])
    if (validation.code !== 0 || !validation.stdout.includes('PORTABLE UPDATE VALIDATION: PASSED')) {
      throw new Error('Downloaded update failed validation: ' + (validation.stderr || validation.stdout || 'Unknown validation error.'))
    }

    const versionMatch = validation.stdout.match(/APP VERSION:\s*(.+)/)
    if (!versionMatch) {
      throw new Error('Application version missing from downloaded package.')
    }
    const appVersion = versionMatch[1].trim()

    const update = await runPowerShell(RESTORE_SCRIPT, [
      '-ZipPath',
      zipPath,
      '-PortableRoot',
      PORTABLE_ROOT,
      '-ConfirmRestore'
    ])

    if (update.code !== 0 || !update.stdout.includes('PORTABLE UPDATE: SUCCESS')) {
      throw new Error('OTA installation failed: ' + (update.stderr || update.stdout || 'Unknown restore error.'))
    }

    sendJson(res, 200, {
      success: true,
      message: `OTA UPDATE TO V${appVersion} COMPLETED. PLEASE RESTART THE LAUNCHER.`,
      appVersion,
      output: update.stdout
    })
  } catch (error) {
    console.error('OTA INSTALL ERROR:', error.message)
    sendJson(res, 500, {
      success: false,
      message: error.message || 'OTA installation failed.'
    })
  } finally {
    if (otaFolder) {
      await rm(otaFolder, { recursive: true, force: true }).catch(() => {})
    }
    updateInProgress = false
  }
}

async function handleExport(req, res) {
  if (updateInProgress) {
    sendJson(res, 409, { success: false, message: 'Another update operation is already running.' })
    return
  }

  updateInProgress = true
  let exportFolder = null
  const origin = req.headers.origin || 'http://127.0.0.1:5180'
  const exportVersion = getCurrentInstalledVersion()

  try {
    if (!existsSync(EXPORT_SCRIPT) || !existsSync(VALIDATOR)) {
      throw new Error('Portable update export or validator script is missing.')
    }

    await mkdir(TEMP_ROOT, { recursive: true })
    exportFolder = await mkdtemp(path.join(TEMP_ROOT, 'EXPORT_'))
    const zipPath = path.join(exportFolder, 'portable-update.zip')

    const exported = await runPowerShell(EXPORT_SCRIPT, [
      '-PortableRoot',
      PORTABLE_ROOT,
      '-OutputZipPath',
      zipPath,
      '-AppVersion',
      exportVersion
    ])

    if (exported.code !== 0 || !exported.stdout.includes('PORTABLE UPDATE EXPORT: CREATED')) {
      throw new Error('Portable update export failed: ' + (exported.stderr || exported.stdout || 'Unknown export error.'))
    }

    const validation = await runPowerShell(VALIDATOR, ['-ZipPath', zipPath])
    if (validation.code !== 0 || !validation.stdout.includes('PORTABLE UPDATE VALIDATION: PASSED')) {
      throw new Error('Exported ZIP validation failed: ' + (validation.stderr || validation.stdout || 'Unknown validation error.'))
    }

    const fileInfo = await stat(zipPath)
    if (!fileInfo.isFile() || fileInfo.size <= 0) {
      throw new Error('Generated portable update ZIP is invalid or empty.')
    }

    const filename = `JKR_LAUNDRY_POS_UPDATE_V${exportVersion}.zip`

    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': fileInfo.size,
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Expose-Headers': 'Content-Disposition',
      'Vary': 'Origin'
    })

    await pipeline(createReadStream(zipPath), res)
  } catch (error) {
    console.error('EXPORT ERROR:', error.message)
    sendJson(res, 500, { success: false, message: error.message || 'Portable update export error.' })
  } finally {
    if (exportFolder) {
      await rm(exportFolder, { recursive: true, force: true }).catch(() => {})
    }
    updateInProgress = false
  }
}

async function handleValidateOrUpdate(req, res) {
  if (updateInProgress) {
    sendJson(res, 409, { success: false, message: 'Another update operation is already running.' })
    return
  }

  const contentType = (req.headers['content-type'] || '').toLowerCase()
  if (!contentType.startsWith('application/zip')) {
    sendJson(res, 415, { success: false, message: 'Content-Type must be application/zip.' })
    return
  }

  updateInProgress = true
  let uploadFolder = null

  try {
    if (!existsSync(VALIDATOR) || !existsSync(RESTORE_SCRIPT)) {
      throw new Error('Portable update validator or restore script is missing.')
    }

    await mkdir(TEMP_ROOT, { recursive: true })
    uploadFolder = await mkdtemp(path.join(TEMP_ROOT, 'UPLOAD_'))
    const zipPath = path.join(uploadFolder, 'portable-update.zip')

    await receiveZip(req, zipPath)

    const validation = await runPowerShell(VALIDATOR, ['-ZipPath', zipPath])
    if (validation.code !== 0 || !validation.stdout.includes('PORTABLE UPDATE VALIDATION: PASSED')) {
      throw new Error('Update validation failed: ' + (validation.stderr || validation.stdout || 'Unknown validation error.'))
    }

    const versionMatch = validation.stdout.match(/APP VERSION:\s*(.+)/)
    if (!versionMatch) {
      throw new Error('Application version is missing from validation output.')
    }

    const appVersion = versionMatch[1].trim()

    if (req.url === '/validate') {
      sendJson(res, 200, {
        success: true,
        validated: true,
        appVersion,
        output: validation.stdout
      })
      return
    }

    const update = await runPowerShell(RESTORE_SCRIPT, [
      '-ZipPath',
      zipPath,
      '-PortableRoot',
      PORTABLE_ROOT,
      '-ConfirmRestore'
    ])

    if (update.code !== 0 || !update.stdout.includes('PORTABLE UPDATE: SUCCESS')) {
      throw new Error('Portable update failed: ' + (update.stderr || update.stdout || 'Unknown restore error.'))
    }

    sendJson(res, 200, {
      success: true,
      message: 'JKR LAUNDRY POS update completed successfully.',
      appVersion,
      output: update.stdout
    })
  } catch (error) {
    console.error('UPDATE ERROR:', error.message)
    sendJson(res, 500, { success: false, message: error.message || 'Update service error.' })
  } finally {
    if (uploadFolder) {
      await rm(uploadFolder, { recursive: true, force: true }).catch(() => {})
    }
    updateInProgress = false
  }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin

  if (req.method === 'GET' && req.url === '/health' && !origin) {
    sendJson(res, 200, {
      status: 'ready',
      service: 'JKR LAUNDRY POS Update Service',
      app: 'JKR LAUNDRY POS',
      version: getCurrentInstalledVersion()
    })
    return
  }

  if (!ALLOWED_ORIGINS.has(origin)) {
    sendJson(res, 403, { success: false, message: 'Origin not allowed.' })
    return
  }

  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  if (req.method === 'GET' && req.url === '/health') {
    sendJson(res, 200, {
      status: 'ready',
      service: 'JKR LAUNDRY POS Update Service',
      version: getCurrentInstalledVersion()
    })
    return
  }

  if (req.method === 'POST' && req.url === '/ota-check') {
    await handleOtaCheck(req, res)
    return
  }

  if (req.method === 'POST' && req.url === '/ota-install') {
    await handleOtaInstall(req, res)
    return
  }

  if (req.method === 'POST' && req.url === '/export') {
    await handleExport(req, res)
    return
  }

  if (req.method === 'POST' && (req.url === '/validate' || req.url === '/update')) {
    await handleValidateOrUpdate(req, res)
    return
  }

  sendJson(res, 404, { success: false, message: 'Endpoint not found.' })
})

server.on('error', error => {
  console.error('UPDATE SERVICE ERROR:', error.message)
  process.exitCode = 1
})

server.listen(PORT, HOST, () => {
  console.log(`JKR LAUNDRY POS UPDATE SERVICE READY: http://${HOST}:${PORT}`)
  console.log(`PORTABLE ROOT: ${PORTABLE_ROOT}`)
  console.log(`INSTALLED VERSION: ${getCurrentInstalledVersion()}`)
})

function shutdown() {
  server.close(() => process.exit(0))
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)