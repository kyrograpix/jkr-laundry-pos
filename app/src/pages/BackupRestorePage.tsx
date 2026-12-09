import { useState } from 'react'

const INSTALLED_VERSION = '2.1.0'
const DEFAULT_GITHUB_REPO = 'kyrograpix/jkr-laundry-pos'
const DEFAULT_GITHUB_BRANCH = 'main'

interface ReleaseCheckResult {
  versionLabel: string
  releaseName: string
  publishedLabel: string
  releasePageUrl: string
  packageZipUrl: string
  hasUpdate: boolean
}

export default function BackupRestorePage() {
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [latestReleaseText, setLatestReleaseText] = useState('NOT CHECKED')
  const [latestReleaseSubtext, setLatestReleaseSubtext] = useState('Click Check for Updates')
  const [statusBanner, setStatusBanner] = useState('')
  const [isError, setIsError] = useState(false)
  const [releaseData, setReleaseData] = useState<ReleaseCheckResult | null>(null)

  async function fetchLatestGitHubRelease(): Promise<ReleaseCheckResult> {
    const repo = DEFAULT_GITHUB_REPO.trim()
    const branch = DEFAULT_GITHUB_BRANCH.trim() || 'main'

    const relResponse = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    })

    if (relResponse.ok) {
      const data = (await relResponse.json()) as {
        tag_name?: string
        name?: string
        published_at?: string
        html_url?: string
        zipball_url?: string
        assets?: Array<{ browser_download_url?: string; name?: string }>
      }

      const tag = (data.tag_name || '').trim() || `v${INSTALLED_VERSION}`
      const cleanVer = tag.replace(/^v/i, '')
      const zipAsset = data.assets?.find((a) => (a.name || '').toLowerCase().endsWith('.zip'))

      return {
        versionLabel: cleanVer || tag,
        releaseName: data.name || tag,
        publishedLabel: data.published_at
          ? new Date(data.published_at).toLocaleDateString()
          : 'GitHub Release',
        releasePageUrl: data.html_url || `https://github.com/${repo}/releases`,
        packageZipUrl:
          zipAsset?.browser_download_url ||
          data.zipball_url ||
          `https://github.com/${repo}/archive/refs/heads/${branch}.zip`,
        hasUpdate: Boolean(cleanVer && cleanVer !== INSTALLED_VERSION),
      }
    }

    const commitResponse = await fetch(
      `https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`,
      { headers: { Accept: 'application/vnd.github+json' } }
    )

    if (!commitResponse.ok) {
      throw new Error(
        `Unable to reach GitHub release/commit on ${repo} (${relResponse.status}). Check internet connection or publish a release.`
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
      setLatestReleaseSubtext(`Package ready • ${info.publishedLabel}`)

      const anchor = document.createElement('a')
      anchor.href = info.packageZipUrl
      anchor.target = '_blank'
      anchor.rel = 'noopener noreferrer'
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)

      setStatusBanner(
        `Downloading OTA package (${info.versionLabel}) from GitHub. Extract and overwrite app/dist while keeping local browser data intact, then press Ctrl + Shift + R.`
      )
    } catch (err) {
      setIsError(true)
      setStatusBanner(
        err instanceof Error ? err.message : 'Unable to download OTA update package.'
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
                Check and install verified updates directly from GitHub Releases.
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
            GITHUB OTA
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
              backgroundColor: '#93c5fd',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '12px',
              letterSpacing: '0.04em',
              cursor: checking || installing ? 'not-allowed' : 'pointer',
            }}
          >
            {installing ? '↓ PREPARING OTA...' : '↓ DOWNLOAD & INSTALL OTA'}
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