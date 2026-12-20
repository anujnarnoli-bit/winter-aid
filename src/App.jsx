
import { useState, useEffect, useRef } from "react";
import {
  Snowflake, Plus, Heart, Package,
  AlertTriangle, CheckCircle, MapPin, Brain,
  TrendingUp
} from "lucide-react";
import "./App.css";
import "leaflet/dist/leaflet.css";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";

const API_URL =
  "https://whgrwd9281.execute-api.ap-south-1.amazonaws.com";

function App() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [analyzingId, setAnalyzingId] = useState(null);
  const [aiResults, setAiResults] = useState({});
  const [error, setError] = useState("");
  const [locationCoords, setLocationCoords] = useState({});
const geocodedLocations = useRef({});
  const [form, setForm] = useState({
    name: "",
    item: "Blankets",
    location: "",
    urgency: "Medium"
  });
  const locationKey = [
  ...new Set(requests.map(r => r.location).filter(Boolean))
].join("|");

useEffect(() => {
  let cancelled = false;

  async function geocodeLocations() {
    for (const location of locationKey.split("|").filter(Boolean)) {
      if (geocodedLocations.current[location]) continue;

      try {
        const query = encodeURIComponent(`${location}, India`);

        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${query}`
        );

        const data = await res.json();

        if (data.length > 0 && !cancelled) {
          const coords = {
            lat: Number(data[0].lat),
            lng: Number(data[0].lon)
          };

          geocodedLocations.current[location] = coords;

          setLocationCoords(prev => ({
            ...prev,
            [location]: coords
          }));
        }
      } catch (err) {
        console.error("Location lookup failed:", location, err);
      }

      // Respect OpenStreetMap's public service rate limit
      await new Promise(resolve => setTimeout(resolve, 1100));

      if (cancelled) return;
    }
  }

  geocodeLocations();

  return () => {
    cancelled = true;
  };
}, [locationKey]);

  // 1. Fetch requests from AWS
 
  // 1. Fetch requests from AWS and restore saved AI results
  useEffect(() => {
    async function fetchRequests() {
      try {
        const res = await fetch(`${API_URL}/requests`);
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.message || "Failed to load requests");
        }

        const fetchedRequests = Array.isArray(data) ? data : [];

        setRequests(fetchedRequests);

        // Restore AI results saved in DynamoDB
        const savedAIResults = {};

        fetchedRequests.forEach(request => {
          if (request.aiPriority) {
            savedAIResults[request.id] = {
              priority: request.aiPriority,
              reason: request.aiReason || "",
              recommendedAction: request.aiRecommendedAction || ""
            };
          }
        });

        setAiResults(savedAIResults);

      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    fetchRequests();
  }, []);


  // 2. Submit request
  async function addRequest(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch(`${API_URL}/requests`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(form)
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to submit request");
      }

      setRequests(prev => [data, ...prev]);

      setForm({
        name: "",
        item: "Blankets",
        location: "",
        urgency: "Medium"
      });

    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  // 3. Fulfill request
  async function fulfillRequest(id) {
    setUpdatingId(id);
    setError("");

    try {
      const res = await fetch(
        `${API_URL}/requests/${encodeURIComponent(id)}/fulfill`,
        { method: "PATCH" }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to fulfill request");
      }

      setRequests(prev =>
        prev.map(r => r.id === id ? data : r)
      );

    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  }

  // 4. Gemini AI analysis
  
const analyzeWithAI = async (r) => {
  setAnalyzingId(r.id);
  setError("");

  try {
    const res = await fetch(`${API_URL}/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        id: r.id,
        item: r.item,
        location: r.location,
        urgency: r.urgency,
        description: r.description || ""
      })
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.message || "AI analysis failed");
    }

    setAiResults(prev => ({
      ...prev,
      [r.id]: data
    }));

    // Update the request in the dashboard
    setRequests(prev =>
      prev.map(request =>
        request.id === r.id
          ? {
              ...request,
              aiPriority: data.priority,
              aiReason: data.reason,
              aiRecommendedAction: data.recommendedAction
            }
          : request
      )
    );

  } catch (err) {
    setError(err.message);
  } finally {
    setAnalyzingId(null);
  }
};


  // 5. Dashboard statistics
  const fulfilled = requests.filter(
    r => r.status === "Fulfilled"
  ).length;

  const priorityScore = {
    High: 3,
    Medium: 2,
    Low: 1
  };

  function getPriority(r) {
    return aiResults[r.id]?.priority || r.urgency || "Low";
  }

  const pendingRequests = requests.filter(
    r => r.status === "Pending"
  );

  const aiUrgent = pendingRequests.filter(
    r => getPriority(r) === "High"
  ).length;

  const highCount = pendingRequests.filter(
    r => getPriority(r) === "High"
  ).length;

  const mediumCount = pendingRequests.filter(
    r => getPriority(r) === "Medium"
  ).length;

  const lowCount = pendingRequests.filter(
    r => getPriority(r) === "Low"
  ).length;

  const totalPending = pendingRequests.length;

  // 6. Sort by priority
  const sortedRequests = [...requests].sort((a, b) => {
    return priorityScore[getPriority(b)] -
      priorityScore[getPriority(a)];
  });

  // 7. Calculate breakdown percentages
  const getPercentage = count =>
    totalPending === 0
      ? 0
      : Math.round((count / totalPending) * 100);

  return (
    <div className="app">

      <nav>
        <h2><Snowflake /> WinterAid</h2>
        <span>Community Relief Platform</span>
      </nav>

      <header>
        <h1>Help your community stay warm.</h1>
        <p>
          Connect people in need with volunteers and donations.
        </p>
      </header>

      {error && (
        <p role="alert" style={{ color: "red", marginBottom: 15 }}>
          {error}
        </p>
      )}

      {/* Main Statistics */}
      <section className="stats">

        <div className="stat">
          <Package />
          <h2>{requests.length}</h2>
          <p>Total Requests</p>
        </div>

        <div className="stat ai-stat">
          <Brain />
          <h2>{aiUrgent}</h2>
          <p>AI Emergency Requests</p>
        </div>

        <div className="stat">
          <CheckCircle />
          <h2>{fulfilled}</h2>
          <p>Fulfilled</p>
        </div>

      </section>
      {/* AI Emergency Map */}
<section className="panel map-panel">
  <h2>
    <MapPin /> AI Emergency Map
  </h2>

  <p className="breakdown-subtitle">
    Visualizing community relief requests across India.
  </p>

  <div className="map-legend">
    <span>🔴 High Priority</span>
    <span>🟠 Medium Priority</span>
    <span>🟢 Low Priority</span>
  </div>

  <MapContainer
    center={[23.3441, 85.3096]}
    zoom={6}
    scrollWheelZoom={true}
    style={{ height: "420px", width: "100%", borderRadius: "12px" }}
  >
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    />

    {requests.map(request => {
      const coords = locationCoords[request.location];
      if (!coords) return null;

      const priority = getPriority(request);

      const markerColor =
        priority === "High" ? "#dc2626" :
        priority === "Medium" ? "#f59e0b" :
        "#16a34a";

      return (
        <CircleMarker
          key={request.id}
          center={[coords.lat, coords.lng]}
          radius={10}
          pathOptions={{
            color: markerColor,
            fillColor: markerColor,
            fillOpacity: 0.8
          }}
        >
          <Popup>
            <strong>{request.item}</strong>
            <br />
            Location: {request.location}
            <br />
            Priority: {priority}
            <br />
            Status: {request.status}
          </Popup>
        </CircleMarker>
      );
    })}
  </MapContainer>

  <p className="breakdown-footer">
    Map markers show approximate city locations, not exact addresses.
  </p>
</section>
      {/* Priority Breakdown */}
      <section className="panel breakdown-panel">

        <h2>
          <TrendingUp /> Request Priority Breakdown
        </h2>

        <p className="breakdown-subtitle">
          Pending community requests classified by AI priority
          or submitted urgency.
        </p>

        <div className="breakdown-cards">

          <div className="breakdown-card high-card">
            <AlertTriangle />
            <h3>{highCount}</h3>
            <p>High Priority</p>
            <span>{getPercentage(highCount)}%</span>
          </div>

          <div className="breakdown-card medium-card">
            <AlertTriangle />
            <h3>{mediumCount}</h3>
            <p>Medium Priority</p>
            <span>{getPercentage(mediumCount)}%</span>
          </div>

          <div className="breakdown-card low-card">
            <CheckCircle />
            <h3>{lowCount}</h3>
            <p>Low Priority</p>
            <span>{getPercentage(lowCount)}%</span>
          </div>

        </div>

        <div className="priority-bar">
          {totalPending > 0 && (
            <>
              <div
                className="bar-high"
                style={{ width: `${getPercentage(highCount)}%` }}
              />
              <div
                className="bar-medium"
                style={{ width: `${getPercentage(mediumCount)}%` }}
              />
              <div
                className="bar-low"
                style={{ width: `${getPercentage(lowCount)}%` }}
              />
            </>
          )}
        </div>

        <p className="breakdown-footer">
          {totalPending} pending requests · {fulfilled} fulfilled
        </p>

      </section>

      <main>

        {/* Submit Request */}
        <section className="panel">

          <h2><Plus /> Submit a Request</h2>

          <form onSubmit={addRequest}>

            <label>Name</label>
            <input
              required
              value={form.name}
              onChange={e => setForm({
                ...form,
                name: e.target.value
              })}
              placeholder="Your name"
            />

            <label>Required Item</label>
            <select
              value={form.item}
              onChange={e => setForm({
                ...form,
                item: e.target.value
              })}
            >
              <option>Blankets</option>
              <option>Warm Clothes</option>
              <option>Food</option>
              <option>Shelter</option>
            </select>

            <label>Location</label>
            <input
              required
              value={form.location}
              onChange={e => setForm({
                ...form,
                location: e.target.value
              })}
              placeholder="City or area"
            />

            <label>Urgency</label>
            <select
              value={form.urgency}
              onChange={e => setForm({
                ...form,
                urgency: e.target.value
              })}
            >
              <option>Low</option>
              <option>Medium</option>
              <option>High</option>
            </select>

            <button type="submit" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Request"}
            </button>

          </form>

        </section>

        {/* Community Requests */}
        <section className="panel">

          <h2><Heart /> Community Requests</h2>

          <p className="priority-note">
            <Brain size={15} /> AI-analyzed requests are ranked
            by AI priority. Other requests use submitted urgency.
          </p>

          {loading ? (
            <p>Loading requests from AWS...</p>
          ) : sortedRequests.length === 0 ? (
            <p>No community requests yet.</p>
          ) : (

            sortedRequests.map(r => {

              const ai = aiResults[r.id];
              const priority = getPriority(r);

              const isEmergency =
                priority === "High" && r.status === "Pending";

              return (
                <div
                  className={`request ${isEmergency ? "emergency-request" : ""}`}
                  key={r.id}
                >

                  <div className="request-details">

                    {isEmergency && (
                      <div className="emergency-label">
                        <AlertTriangle size={15} />
                        HIGH PRIORITY - NEEDS ATTENTION
                      </div>
                    )}

                    <h3>{r.item}</h3>

                    <p>
                      {r.name} · <MapPin size={14} /> {r.location}
                    </p>

                    <span className={priority.toLowerCase()}>
                      {priority} Priority
                    </span>

                    <span className="status">
                      {r.status}
                    </span>

                    {ai && (
                      <div className="ai-result">
                        <h4>
                          <Brain size={17} /> Gemini AI Analysis
                        </h4>

                        <p>
                          <strong>AI Priority:</strong>{" "}
                          {ai.priority}
                        </p>

                        <p>
                          <strong>Reason:</strong>{" "}
                          {ai.reason}
                        </p>

                        <p>
                          <strong>Recommended Action:</strong>{" "}
                          {ai.recommendedAction}
                        </p>

                        <small>
                          AI recommendation — human review required.
                        </small>
                      </div>
                    )}

                  </div>

                  <div className="request-actions">

                    {r.status === "Pending" && (
                      <>
                        <button
                          onClick={() => analyzeWithAI(r)}
                          disabled={analyzingId !== null}
                        >
                          {analyzingId === r.id
                            ? "Analyzing..."
                            : <><Brain size={15} /> Analyze with AI</>}
                        </button>

                        <button
                          disabled={updatingId === r.id}
                          onClick={() => fulfillRequest(r.id)}
                        >
                          {updatingId === r.id
                            ? "Updating..."
                            : "Fulfill"}
                        </button>
                      </>
                    )}

                  </div>

                </div>
              );
            })

          )}

        </section>

      </main>

    </div>
  );
}

export default App;
