import { useState } from 'react'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { CapacitorUpdater } from '@capgo/capacitor-updater'

interface ReleaseInfo {
  versionLabel: string
  releaseName: string
  publishedLabel: string
  releasePageUrl: string
  packageZipUrl: string
  hasUpdate: boolean
}

const INSTALLED_VERSION = '2.3.0'
const LOCAL_UPDATE_SERVICE = 'http://127.0.0.1:4180'

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0)
    if (diff !== 0) return diff > 0 ? 1 : -1
  }
  return 0
}

export function BackupRestorePage() {
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [releaseData, setReleaseData] = useState<ReleaseInfo | null>(null)
  const [latestReleaseText, setLatestReleaseText] = useState(INSTALLED_VERSION)
  const [latestReleaseSubtext, setLatestReleaseSubtext] = useState('Click Check for Updates')
  const [statusBanner, setStatusBanner] = useState('')
  const [isError, setIsError] = useState(false)

  async function fetchLatestGitHubRelease(): Promise<ReleaseInfo> {
    const repo = 'kyrograpix/jkr-laundry-pos'
    const branch = 'main'

    const relResponse = await fetch(
      `https://api.github.com/repos/${repo}/releases/latest`,
      { headers: { Accept: 'application/vnd.github+json' } }
    )

    if (relResponse.ok) {
      const relJson = (await relResponse.json()) as {
        tag_name?: string
        name?: string
        published_at?: string
        html_url?: string
        assets?: Array<{ name?: string; browser_download_url?: string }>
      }

      const rawTag = (relJson.tag_name || relJson.name || '').trim()
      const cleanVersion = rawTag.replace(/^v/i, '') || INSTALLED_VERSION
      const assets = Array.isArray(relJson.assets) ? relJson.assets : []
      const zipAsset =
        assets.find((a) => (a.name || '').toUpperCase().includes('JKR_LAUNDRY_POS_UPDATE') && (a.name || '').toLowerCase().endsWith('.zip')) ||
        assets.find((a) => (a.name || '').toLowerCase().endsWith('.zip'))

      return {
        versionLabel: cleanVersion,
        releaseName: relJson.name || `Release ${cleanVersion}`,
        publishedLabel: relJson.published_at
          ? new Date(relJson.published_at).toLocaleDateString()
          : 'GitHub Release',
        releasePageUrl: relJson.html_url || `https://github.com/${repo}/releases`,
        packageZipUrl:
          zipAsset?.browser_download_url ||
          `https://github.com/${repo}/archive/refs/tags/${encodeURIComponent(rawTag || `v${cleanVersion}`)}.zip`,
        hasUpdate: compareSemver(cleanVersion, INSTALLED_VERSION) > 0,
      }
    }

    const commitResponse = await fetch(
      `https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`,
      { headers: { Accept: 'application/vnd.github+json' } }
    )

    if (!commitResponse.ok) {
      throw new Error(
        `Unable to reach GitHub release/commit on ${repo} (${relResponse.status}). Check internet connection.`
      )
    }

    const commitJson = (await commitResponse.json()) as {
      sha?: string
      html_url?: string
      commit?: { message?: string; author?: { date?: string } }
    }

    const shortSha = (commitJson.sha || '').slice(0, 7) || branch
    const msg = (commitJson.commit?.message || 'Latest build').split('\n')[0]

    return {
      versionLabel: `${branch}-${shortSha}`,
      releaseName: msg,
      publishedLabel: commitJson.commit?.author?.date
        ? new Date(commitJson.commit.author.date).toLocaleDateString()
        : 'Latest Commit',
      releasePageUrl: commitJson.html_url || `https://github.com/${repo}/tree/${branch}`,
      packageZipUrl: `https://github.com/${repo}/archive/refs/heads/${branch}.zip`,
      hasUpdate: true,
    }
  }

  async function handleCheckForUpdates() {
    setChecking(true)
    setIsError(false)
    setStatusBanner('')
    try {
      const info = await fetchLatestGitHubRelease()
      setReleaseData(info)
      setLatestReleaseText(info.versionLabel.toUpperCase())
      setLatestReleaseSubtext(
        info.hasUpdate
          ? `Update available • ${info.publishedLabel}`
          : `Up to date • ${info.publishedLabel}`
      )
      setStatusBanner(
        info.hasUpdate
          ? `New release found (${info.versionLabel}). Click Download & Install OTA to proceed.`
          : `System is on the latest checked release (${info.versionLabel}).`
      )
    } catch (err) {
      setIsError(true)
      setLatestReleaseText('CHECK FAILED')
      setLatestReleaseSubtext('Release not published yet or offline')
      setStatusBanner(
        err instanceof Error ? err.message : 'Failed to check GitHub Releases.'
      )
    } finally {
      setChecking(false)
    }
  }

  async function handleDownloadAndInstallOta() {
    setInstalling(true)
    setIsError(false)
    setStatusBanner('')
    try {
      const info = releaseData || (await fetchLatestGitHubRelease())
      setReleaseData(info)
      setLatestReleaseText(info.versionLabel.toUpperCase())

      // 1. Android Native: Open latest APK release page directly
      if (Capacitor.isNativePlatform()) {
        const targetUrl = info.releasePageUrl || 'https://github.com/kyrograpix/jkr-laundry-pos/releases/latest'
        window.open(targetUrl, '_blank')
        setIsError(false)
        setStatusBanner('Opened latest GitHub release page to download and install the latest APK.')
        return
      }

      if (false && Capacitor.isNativePlatform()) {
        setStatusBanner(`Downloading & installing v${info.versionLabel} on Android...`)
        try {
          const bundle = await CapacitorUpdater.download({
            url: info.packageZipUrl,
            version: info.versionLabel,
          })
          await CapacitorUpdater.set(bundle)
          setStatusBanner(`Update v${info.versionLabel} installed! Reloading app...`)
          setTimeout(() => window.location.reload(), 600)
          return
        } catch (capErr) {
          const capMsg = (capErr instanceof Error) ? capErr.message : String(capErr)
          try {
            const headOrGet = await CapacitorHttp.get({
              url: info.packageZipUrl,
              responseType: 'blob',
            })
            if (headOrGet.status < 200 || headOrGet.status >= 300) {
              throw new Error(`HTTP ${headOrGet.status}`)
            }
            window.open(info.packageZipUrl, '_blank')
            throw new Error(`Native OTA downloader unavailable on this tablet (${capMsg}). ZIP link verified (HTTP ${headOrGet.status}) and opened in browser—install via APK for Android updates.`)
          } catch (dlErr) {
            const dlMsg = (dlErr instanceof Error) ? dlErr.message : String(dlErr)
            throw new Error(`Native CapacitorUpdater download failed (${capMsg}); CapacitorHttp check failed: ${dlMsg}`)
          }
        }
      }

      // 2. Windows Portable 1-Click OTA via Local Update Service (port 4180)
      let serviceReady = false
      try {
        const health = await fetch(`${LOCAL_UPDATE_SERVICE}/health`, { method: 'GET' })
        serviceReady = health.ok
      } catch {
        serviceReady = false
      }

      if (serviceReady) {
        setStatusBanner(`Installing v${info.versionLabel} automatically via Portable Update Service...`)
        const installRes = await fetch(`${LOCAL_UPDATE_SERVICE}/ota-install`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            downloadUrl: info.packageZipUrl,
            version: info.versionLabel,
          }),
        })
        const installJson = (await installRes.json()) as { success?: boolean; message?: string }
        if (!installRes.ok || !installJson.success) {
          throw new Error(installJson.message || 'Portable 1-Click OTA installation failed.')
        }
        setLatestReleaseSubtext(`Installed • ${info.publishedLabel}`)
        setStatusBanner(`1-Click OTA Update to v${info.versionLabel} completed! Reloading...`)
        setTimeout(() => window.location.reload(), 900)
        return
      }

      // 3. Fallback: Direct ZIP download if opened outside Portable Launcher
      setLatestReleaseSubtext(`Package ready • ${info.publishedLabel}`)
      const anchor = document.createElement('a')
      anchor.href = info.packageZipUrl
      anchor.target = '_blank'
      anchor.rel = 'noopener noreferrer'
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)

      setStatusBanner(
        `Downloading OTA package (${info.versionLabel}). Open via Start-JKR-Laundry-POS.bat next time for automatic 1-Click OTA without extracting.`
      )
    } catch (err) {
      setIsError(true)
      setStatusBanner(
        err instanceof Error ? err.message : 'Unable to install OTA update package.'
      )
    } finally {
      setInstalling(false)
    }
  }

  return (
    <div
      style={{
        padding: '16px 22px 24px 22px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        backgroundColor: '#f8fafc',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: '#dcfce7',
                color: '#16a34a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '18px',
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              ☁
            </div>
            <div>
              <h1
                style={{
                  margin: 0,
                  fontSize: '17px',
                  fontWeight: 800,
                  letterSpacing: '0.02em',
                  color: '#0f172a',
                  lineHeight: 1.25,
                }}
              >
                ONLINE OTA UPDATE
              </h1>
              <p
                style={{
                  margin: '3px 0 0 0',
                  fontSize: '13px',
                  color: '#64748b',
                }}
              >
                1-Click verified updates directly from GitHub Releases (No ZIP extraction needed).
              </p>
            </div>
          </div>

          <span
            style={{
              backgroundColor: '#dcfce7',
              color: '#15803d',
              fontSize: '11px',
              fontWeight: 800,
              letterSpacing: '0.05em',
              padding: '5px 11px',
              borderRadius: '999px',
            }}
          >
            1-CLICK GITHUB OTA
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '14px',
          }}
        >
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '16px 18px',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '0.06em',
                color: '#64748b',
              }}
            >
              INSTALLED VERSION
            </div>
            <div
              style={{
                fontSize: '26px',
                fontWeight: 900,
                color: '#1d4ed8',
                marginTop: '6px',
                lineHeight: 1.15,
              }}
            >
              {INSTALLED_VERSION}
            </div>
            <div
              style={{
                fontSize: '12px',
                color: '#64748b',
                marginTop: '6px',
              }}
            >
              Active production build
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '16px 18px',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '0.06em',
                color: '#64748b',
              }}
            >
              LATEST ONLINE RELEASE
            </div>
            <div
              style={{
                fontSize: '24px',
                fontWeight: 900,
                color: '#1d4ed8',
                marginTop: '7px',
                lineHeight: 1.2,
                wordBreak: 'break-word',
              }}
            >
              {latestReleaseText}
            </div>
            <div
              style={{
                fontSize: '12px',
                color: '#64748b',
                marginTop: '6px',
              }}
            >
              {latestReleaseSubtext}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            disabled={checking || installing}
            onClick={() => void handleCheckForUpdates()}
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#1d4ed8',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '12px',
              letterSpacing: '0.04em',
              cursor: checking || installing ? 'not-allowed' : 'pointer',
              opacity: checking || installing ? 0.75 : 1,
            }}
          >
            {checking ? '↻ CHECKING...' : '↻ CHECK FOR UPDATES'}
          </button>

          <button
            type="button"
            disabled={checking || installing}
            onClick={() => void handleDownloadAndInstallOta()}
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#16a34a',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '12px',
              letterSpacing: '0.04em',
              cursor: checking || installing ? 'not-allowed' : 'pointer',
              opacity: checking || installing ? 0.75 : 1,
            }}
          >
            {Capacitor.isNativePlatform() ? 'DOWNLOAD LATEST APK' : installing ? '↓ INSTALLING OTA...' : '↓ DOWNLOAD & INSTALL OTA'}
          </button>
        </div>

        {statusBanner && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              fontSize: '12.5px',
              fontWeight: 600,
              backgroundColor: isError ? '#fef2f2' : '#eff6ff',
              color: isError ? '#b91c1c' : '#1e40af',
              border: `1px solid ${isError ? '#fecaca' : '#bfdbfe'}`,
            }}
          >
            {statusBanner}
          </div>
        )}
      </div>
    </div>
  )
}

export default BackupRestorePage
