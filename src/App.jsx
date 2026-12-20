
import { useState, useEffect, useRef } from "react";
import {
  Snowflake, Plus, Heart, Package,
  AlertTriangle, CheckCircle, MapPin, Brain,
  TrendingUp, Users, Bell, Languages,
  Minus, Sparkles, Clock
} from "lucide-react";

import "./App.css";
import "leaflet/dist/leaflet.css";
import {
  MapContainer, TileLayer, CircleMarker, Popup
} from "react-leaflet";

const API_URL =
  "https://whgrwd9281.execute-api.ap-south-1.amazonaws.com";

const initialInventory = {
  Blankets: 0,
  "Warm Clothes": 0,
  Food: 0,
  Shelter: 0
};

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

  // Donation inventory
  const [inventory, setInventory] = useState(() => {
    try {
      return {
        ...initialInventory,
        ...JSON.parse(
          localStorage.getItem("winteraid-inventory") || "{}"
        )
      };
    } catch {
      return initialInventory;
    }
  });

  // Multilingual assistant
  const [language, setLanguage] = useState("en");
  const [assistantText, setAssistantText] = useState("");
  const [assistantMessage, setAssistantMessage] = useState("");

  useEffect(() => {
    localStorage.setItem(
      "winteraid-inventory",
      JSON.stringify(inventory)
    );
  }, [inventory]);

  // Location geocoding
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
          console.error("Location lookup failed:", err);
        }

        await new Promise(resolve => setTimeout(resolve, 1100));

        if (cancelled) return;
      }
    }

    geocodeLocations();

    return () => {
      cancelled = true;
    };
  }, [locationKey]);

  // Fetch requests and saved AI analysis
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

        const savedAIResults = {};

        fetchedRequests.forEach(request => {
          if (request.aiPriority) {
            savedAIResults[request.id] = {
              priority: request.aiPriority,
              reason: request.aiReason || "",
              recommendedAction:
                request.aiRecommendedAction || ""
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

  // Submit request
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

  // Fulfill request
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

  // Gemini AI analysis
  async function analyzeWithAI(r) {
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
  }

  // Priority calculations
  const priorityScore = {
    High: 3,
    Medium: 2,
    Low: 1
  };

  function getPriority(r) {
    return aiResults[r.id]?.priority || r.urgency || "Low";
  }

  const fulfilled = requests.filter(
    r => r.status === "Fulfilled"
  ).length;

  const pendingRequests = requests.filter(
    r => r.status === "Pending"
  );

  const totalRequests = requests.length;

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

  const aiAnalyzed = requests.filter(
    r => r.aiPriority
  ).length;

  const fulfillmentRate = totalRequests === 0
    ? 0
    : Math.round((fulfilled / totalRequests) * 100);

  const getPercentage = count =>
    totalPending === 0
      ? 0
      : Math.round((count / totalPending) * 100);

  // Community impact
  const blanketsFulfilled = requests.filter(
    r => r.item === "Blankets" && r.status === "Fulfilled"
  ).length;

  const clothesFulfilled = requests.filter(
    r => r.item === "Warm Clothes" && r.status === "Fulfilled"
  ).length;

  const foodFulfilled = requests.filter(
    r => r.item === "Food" && r.status === "Fulfilled"
  ).length;

  const shelterFulfilled = requests.filter(
    r => r.item === "Shelter" && r.status === "Fulfilled"
  ).length;

  // Sort requests by priority
  const sortedRequests = [...requests].sort((a, b) => {
    return priorityScore[getPriority(b)] -
      priorityScore[getPriority(a)];
  });

  // FEATURE 1: Smart Volunteer Matching
  const volunteerMatches = pendingRequests
    .map(request => ({
      ...request,
      matchPriority: getPriority(request),
      matchScore:
        (priorityScore[getPriority(request)] || 0) * 100 +
        (request.location ? 10 : 0)
    }))
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 5);

  // FEATURE 2: Emergency Alerts
  const emergencyRequests = pendingRequests.filter(
    r => getPriority(r) === "High"
  );

  // FEATURE 3: Donation Inventory
  function changeInventory(item, amount) {
    setInventory(prev => ({
      ...prev,
      [item]: Math.max(0, (Number(prev[item]) || 0) + amount)
    }));
  }

  // FEATURE 4: Multilingual guided assistant
  function processAssistant() {
    const text = assistantText.toLowerCase();

    let detectedItem = null;
    let detectedUrgency = "Medium";

    const itemKeywords = [
      {
        item: "Blankets",
        words: [
          "blanket", "blankets", "कंबल", "कम्बल"
        ]
      },
      {
        item: "Warm Clothes",
        words: [
          "clothes", "cloth", "jacket", "sweater",
          "कपड़े", "कपड़ा", "जैकेट", "स्वेटर"
        ]
      },
      {
        item: "Food",
        words: [
          "food", "hungry", "meal", "खाना",
          "भोजन", "भूख"
        ]
      },
      {
        item: "Shelter",
        words: [
          "shelter", "house", "homeless", "रहने",
          "आश्रय", "घर", "बेघर"
        ]
      }
    ];

    for (const entry of itemKeywords) {
      if (entry.words.some(word => text.includes(word))) {
        detectedItem = entry.item;
        break;
      }
    }

    const highWords = [
      "urgent", "emergency", "immediately",
      "danger", "elderly", "बुजुर्ग", "तुरंत",
      "आपातकाल", "बहुत जरूरी"
    ];

    const lowWords = [
      "not urgent", "later", "कम जरूरी"
    ];

    if (highWords.some(word => text.includes(word))) {
      detectedUrgency = "High";
    }

    if (lowWords.some(word => text.includes(word))) {
      detectedUrgency = "Low";
    }

    if (!detectedItem) {
      setAssistantMessage(
        language === "hi"
          ? "कृपया कंबल, कपड़े, खाना या आश्रय की जरूरत बताएं।"
          : "Please mention blankets, clothes, food, or shelter."
      );
      return;
    }

    setForm(prev => ({
      ...prev,
      item: detectedItem,
      urgency: detectedUrgency
    }));

    setAssistantMessage(
      language === "hi"
        ? `${detectedItem} की जरूरत पहचानी गई। अब अपना नाम और स्थान भरें।`
        : `${detectedItem} need detected. Please enter your name and location.`
    );

  }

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
        <p role="alert" style={{
          color: "red",
          marginBottom: 15
        }}>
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

      {/* Community Impact Dashboard */}
      <section className="panel impact-panel">

        <h2><Heart /> Community Impact Dashboard</h2>

        <p className="breakdown-subtitle">
          Measuring WinterAid's contribution to community relief.
        </p>

        <div className="breakdown-cards">

          <div className="breakdown-card">
            <Package />
            <h3>{totalRequests}</h3>
            <p>Total Requests</p>
          </div>

          <div className="breakdown-card">
            <CheckCircle />
            <h3>{fulfilled}</h3>
            <p>Fulfilled Requests</p>
          </div>

          <div className="breakdown-card">
            <Brain />
            <h3>{aiAnalyzed}</h3>
            <p>AI Analyzed</p>
          </div>

          <div className="breakdown-card">
            <TrendingUp />
            <h3>{fulfillmentRate}%</h3>
            <p>Fulfillment Rate</p>
          </div>

        </div>

        <h3 style={{ marginTop: 25 }}>Fulfilled Categories</h3>

        {[
          { name: "Blankets", count: blanketsFulfilled },
          { name: "Warm Clothes", count: clothesFulfilled },
          { name: "Food", count: foodFulfilled },
          { name: "Shelter", count: shelterFulfilled }
        ].map(item => (
          <div key={item.name} style={{
            display: "flex",
            justifyContent: "space-between",
            padding: "12px 0",
            borderBottom: "1px solid #ddd"
          }}>
            <span>{item.name}</span>
            <strong>{item.count} fulfilled</strong>
          </div>
        ))}

        <p style={{ marginTop: 20 }}>
          Overall Fulfillment Progress: {fulfillmentRate}%
        </p>

        <div style={{
          height: 12,
          background: "#e5e7eb",
          borderRadius: 10,
          overflow: "hidden"
        }}>
          <div style={{
            width: `${fulfillmentRate}%`,
            height: "100%",
            background: "#16a34a",
            transition: "width 0.4s ease"
          }} />
        </div>

      </section>

      {/* FEATURE 2: Emergency Alert System */}
      <section className="panel">

        <h2>
          <Bell /> Emergency Alert Center
        </h2>

        <p className="breakdown-subtitle">
          Pending requests marked as high priority.
        </p>

        {emergencyRequests.length === 0 ? (
          <p>
            <CheckCircle size={16} />
            No high-priority pending requests currently identified.
          </p>
        ) : (
          emergencyRequests.map(request => (
            <div
              className="request emergency-request"
              key={request.id}
            >
              <div className="request-details">

                <div className="emergency-label">
                  <AlertTriangle size={15} />
                  HIGH PRIORITY ALERT
                </div>

                <h3>{request.item}</h3>

                <p>
                  {request.name} · {request.location}
                </p>

                <p>
                  {aiResults[request.id]?.reason ||
                    "High urgency reported. Review this request promptly."}
                </p>

                <strong>
                  Suggested action:{" "}
                  {aiResults[request.id]?.recommendedAction ||
                    "Verify the request and coordinate local assistance."}
                </strong>

              </div>
            </div>
          ))
        )}

        <small>
          Alerts are based on submitted urgency or AI classification.
          Volunteers must verify each situation.
        </small>

      </section>

      {/* FEATURE 1: Smart Volunteer Matching */}
      <section className="panel">

        <h2>
          <Users /> Smart Volunteer Matching
        </h2>

        <p className="breakdown-subtitle">
          Recommended pending requests ranked by urgency.
        </p>

        {volunteerMatches.length === 0 ? (
          <p>No pending requests available for matching.</p>
        ) : (
          volunteerMatches.map(request => (
            <div className="request" key={request.id}>

              <div className="request-details">

                <h3>{request.item}</h3>

                <p>
                  <MapPin size={14} /> {request.location}
                </p>

                <span className={request.matchPriority.toLowerCase()}>
                  {request.matchPriority} Priority
                </span>

                <p>
                  Suggested volunteer action: Review this request
                  and coordinate assistance in this area.
                </p>

              </div>

              <div className="request-actions">
                <button
                  onClick={() => fulfillRequest(request.id)}
                  disabled={updatingId === request.id}
                >
                  {updatingId === request.id
                    ? "Updating..."
                    : "Fulfill Request"}
                </button>
              </div>

            </div>
          ))
        )}

        <small>
          Recommendations currently use priority ranking, not live
          volunteer availability or travel distance.
        </small>

      </section>

      {/* FEATURE 3: Donation Inventory */}
      <section className="panel">

        <h2>
          <Package /> Donation Inventory
        </h2>

        <p className="breakdown-subtitle">
          Track supplies available for community relief.
        </p>

        {Object.keys(inventory).map(item => (
          <div
            key={item}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              padding: "14px 0",
              borderBottom: "1px solid #ddd",
              flexWrap: "wrap"
            }}
          >

            <div>
              <strong>{item}</strong>
              <p style={{ margin: "5px 0" }}>
                Available: {inventory[item]}
              </p>
            </div>

            <div style={{
              display: "flex",
              alignItems: "center",
              gap: 10
            }}>
              <button
                type="button"
                onClick={() => changeInventory(item, -1)}
              >
                <Minus size={15} />
              </button>

              <strong>{inventory[item]}</strong>

              <button
                type="button"
                onClick={() => changeInventory(item, 1)}
              >
                <Plus size={15} />
              </button>
            </div>

          </div>
        ))}

        <small>
          Inventory is saved in this browser only. It is not shared
          between volunteers or devices yet.
        </small>

      </section>

      {/* Emergency Map */}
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
          style={{
            height: "420px",
            width: "100%",
            borderRadius: "12px"
          }}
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
          Pending requests classified by AI priority or submitted urgency.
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

        {/* FEATURE 4: Multilingual Request Assistant */}
        <section className="panel">

          <h2>
            <Languages /> Multilingual Request Assistant
          </h2>

          <p className="breakdown-subtitle">
            Describe your need in Hindi or English to fill the request form.
          </p>

          <label>Choose language / भाषा चुनें</label>

          <select
            value={language}
            onChange={e => {
              setLanguage(e.target.value);
              setAssistantMessage("");
            }}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
          </select>

          <label>
            {language === "hi"
              ? "अपनी जरूरत बताएं"
              : "Describe your need"}
          </label>

          <textarea
            rows={3}
            value={assistantText}
            onChange={e => setAssistantText(e.target.value)}
            placeholder={
              language === "hi"
                ? "मुझे एक कंबल चाहिए, यह बहुत जरूरी है..."
                : "I need a blanket urgently..."
            }
            style={{
              width: "100%",
              padding: 12,
              borderRadius: 8,
              marginBottom: 12
            }}
          />

          <button
            type="button"
            onClick={processAssistant}
            disabled={!assistantText.trim()}
          >
            <Sparkles size={16} />
            {language === "hi"
              ? "जरूरत पहचानें"
              : "Identify My Need"}
          </button>

          {assistantMessage && (
            <p style={{ marginTop: 15 }}>
              {assistantMessage}
            </p>
          )}

          <small>
            This guided assistant recognizes common Hindi and English
            keywords. Check the suggested item and urgency before submitting.
          </small>

        </section>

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
                  className={`request ${
                    isEmergency ? "emergency-request" : ""
                  }`}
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
