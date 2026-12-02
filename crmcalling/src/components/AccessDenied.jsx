export default function AccessDenied({ page }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '320px',
        padding: '40px',
        textAlign: 'center',
        color: '#64748b',
      }}
    >
      <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔒</div>
      <h2 style={{ margin: '0 0 8px', color: '#374151', fontSize: '20px' }}>Access denied</h2>
      <p style={{ margin: 0, maxWidth: '400px', lineHeight: 1.6 }}>
        You don&apos;t have permission to view {page ? `"${page}"` : 'this page'}.
        Contact your administrator to update your role permissions.
      </p>
    </div>
  )
}
