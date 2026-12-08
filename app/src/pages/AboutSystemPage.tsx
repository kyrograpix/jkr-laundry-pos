export default function AboutSystemPage() {
  return (
    <div style={{ padding: '14px 22px 24px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div>
        <h1
          style={{
            margin: 0,
            fontSize: '24px',
            fontWeight: 800,
            color: 'var(--jkr-theme-color, #0284c7)',
            lineHeight: 1.2,
          }}
        >
          About JKR Laundry POS
        </h1>
        <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
          Offline-first point of sale, order tracking, claim receipt management, and version history.
        </p>
      </div>

      {/* System Information */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1.5px solid var(--jkr-theme-color, #0284c7)',
          borderRadius: '12px',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            backgroundColor: 'var(--jkr-theme-color, #0284c7)',
            color: '#ffffff',
            padding: '10px 16px',
            fontWeight: 700,
            fontSize: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>System Information</span>
          <span style={{ fontSize: '11px', letterSpacing: '0.06em', fontWeight: 800 }}>VERSION 2.0</span>
        </div>

        <div
          style={{
            padding: '14px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '12px',
          }}
        >
          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '12px 14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>System Name</div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
              JKR LAUNDRY POS
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '12px 14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>Application Version</div>
            <div
              style={{
                fontSize: '16px',
                fontWeight: 800,
                color: 'var(--jkr-theme-color, #0284c7)',
                marginTop: '4px',
              }}
            >
              v2.0
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '12px 14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>Operation Mode</div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
              Offline-First Local Storage
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '12px 14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>Receipt Format</div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
              80mm Thermal Print &amp; Save
            </div>
          </div>
        </div>
      </div>

      {/* Development History */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1.5px solid var(--jkr-theme-color, #0284c7)',
          borderRadius: '12px',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            backgroundColor: 'var(--jkr-theme-color, #0284c7)',
            color: '#ffffff',
            padding: '10px 16px',
            fontWeight: 700,
            fontSize: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>Development History</span>
          <span style={{ fontSize: '11px', letterSpacing: '0.05em', fontWeight: 800 }}>
            V1.0 · V1.1 · V1.2 · V1.3 · V1.4 · V2.0
          </span>
        </div>

        <div
          style={{
            padding: '14px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '12px',
          }}
        >
          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span
                style={{
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '6px',
                }}
              >
                01 · V1.0
              </span>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>v1.0</span>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
              Laundry Core Foundation
            </div>
            <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
              Built dedicated laundry service pricing, job order status tracking, laundry supplies inventory, and shop expense monitoring.
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span
                style={{
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '6px',
                }}
              >
                02 · V1.1
              </span>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>v1.1</span>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
              Direct Claim Settlement &amp; 80mm Thermal Print
            </div>
            <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
              Added direct order claim settlement in Sales &amp; Claim History with default 80mm thermal receipt printing and HTML saving.
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span
                style={{
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '6px',
                }}
              >
                03 · V1.2
              </span>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>v1.2</span>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
              Today Claimed Dashboard &amp; Unified Theme UI
            </div>
            <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
              Replaced static inventory status with live Today Claimed monitoring, cleaned laundry inventory labels, and unified UI design across all pages.
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span
                style={{
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '6px',
                }}
              >
                04 · V1.3
              </span>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>v1.3 · Portable</span>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
              Portable Deployment Release
            </div>
            <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
              Packaged JKR Laundry POS v1.3 for standalone portable deployment with offline local storage and 80mm thermal receipt workflow.
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span
                style={{
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '6px',
                }}
              >
                05 · V1.4
              </span>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>v1.4 · GitHub OTA</span>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
              Online OTA Update via GitHub
            </div>
            <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
              Added one-click GitHub release and update checking with portable ZIP packaging while preserving local browser storage.
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid var(--jkr-theme-color, #0284c7)',
              borderRadius: '10px',
              padding: '14px',
              backgroundColor: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span
                style={{
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '6px',
                }}
              >
                06 · V2.0
              </span>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>v2.0 · Cloud Sync &amp; Android</span>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
              Multi-Device Cloud Sync &amp; Stability Upgrade
            </div>
            <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
              Connected Web and Android sync to jkr-laundry-pos with chunked payload upload/download, fixed OrdersPage paidAmount initialization, and preserved session auth state and Android download completion.
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '11px',
          color: '#64748b',
          fontWeight: 600,
          paddingTop: '4px',
        }}
      >
        <span style={{ color: 'var(--jkr-theme-color, #0284c7)', fontWeight: 700 }}>JKR LAUNDRY POS</span>
        <span>OFFLINE-FIRST LAUNDRY MANAGEMENT SYSTEM · V2.0</span>
      </div>
    </div>
  )
}