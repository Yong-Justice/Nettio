export default function ApiHome() {
  return (
    <main style={{ maxWidth: 760, margin: "12vh auto", padding: 24, color: "#17231e" }}>
      <p style={{ color: "#16845b", fontWeight: 700, letterSpacing: 2 }}>NETTIO PLATFORM</p>
      <h1>Nettio API</h1>
      <p>Versioned service endpoints for the Nettio mobile app and operations console.</p>
      <ul>
        <li><code>/api/v1/health</code> — runtime and database readiness</li>
        <li><code>/api/v1/services</code> — active public service catalogue</li>
        <li><code>/api/v1/areas</code> — active service areas</li>
        <li><code>/api/v1/pricing</code> — published XAF prices</li>
        <li><code>/api/v1/overview</code> — non-sensitive catalogue counters</li>
      </ul>
      <p style={{ color: "#68766f", fontSize: 13 }}>Customer, partner, dispatch, payment and admin write endpoints are intentionally not exposed until authentication and role checks are implemented.</p>
    </main>
  );
}
