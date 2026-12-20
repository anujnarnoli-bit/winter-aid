# ❄️ WinterAid – Community Relief Platform

**Making winter safer, one request at a time.**

WinterAid is an AI-powered community relief platform designed to connect people who need essential winter supplies with people willing to help.

It helps communities identify urgent needs, prioritize emergency requests using AI, and coordinate relief efforts through a simple interactive dashboard.

## 🌟 Problem

During winter, vulnerable people may lack basic necessities such as blankets, warm clothing, food, and shelter.

Relief efforts can be difficult to coordinate because:
- Emergency requests are not always prioritized.
- Volunteers may struggle to identify urgent needs.
- Community requests can become scattered and difficult to track.

## 💡 Our Solution

WinterAid provides a centralized platform where people can submit requests for essential supplies and volunteers can view and fulfill them.

AI analyzes requests and recommends their urgency, helping volunteers identify situations that may require immediate attention.

## ✨ Key Features

- **Community Requests:** Submit requests for blankets, warm clothes, food, and shelter.
- **AI-Powered Prioritization:** Uses Gemini AI to classify requests as High, Medium, or Low priority.
- **Emergency Insights:** Displays AI-generated reasons and recommended actions.
- **Interactive Emergency Map:** Visualizes requests geographically using Leaflet and OpenStreetMap.
- **Request Fulfillment:** Volunteers can mark requests as fulfilled.
- **Dashboard Analytics:** Displays total requests, AI emergency requests, fulfillment statistics, and priority breakdown.
- **Cloud Persistence:** Stores requests and AI analysis results using AWS services.

## 🧠 AI Integration

WinterAid integrates Google's Gemini API to analyze submitted requests.

The AI considers information such as:
- Required item
- Location
- Urgency
- Additional request details

It returns:
- Priority level
- Reason for the priority
- Recommended action

**Important:** AI recommendations are decision-support information. Volunteers should verify requests and make the final decisions.

## ☁️ AWS Architecture

WinterAid uses AWS to provide a cloud-based backend.

- **Amazon API Gateway:** Exposes HTTP API endpoints.
- **AWS Lambda:** Processes requests, updates records, and integrates AI analysis.
- **Amazon DynamoDB:** Stores community requests and AI-generated results.
- **AWS IAM:** Controls permissions for backend access to DynamoDB.

### Architecture Diagram

```mermaid
flowchart TD
    A[Community Member / Volunteer] --> B[React Frontend]
    B --> C[Amazon API Gateway]
    C --> D[AWS Lambda]
    D --> E[(Amazon DynamoDB)]
    D --> F[Google Gemini AI]
    F --> D
    D --> C
    C --> B
    B --> G[Leaflet + OpenStreetMap]
```

## 🛠️ Tech Stack

| Category | Technology |
|---|---|
| Frontend | React, Vite |
| Styling | CSS |
| Backend | AWS Lambda, Node.js |
| API | Amazon API Gateway |
| Database | Amazon DynamoDB |
| AI | Google Gemini |
| Maps | Leaflet, OpenStreetMap |
| Version Control | Git, GitHub |

## 🚀 Run Locally

### Prerequisites

- Node.js and npm
- Git

### Installation

```bash
git clone https://github.com/anujnarnoli-bit/winter-aid.git
cd winter-aid
npm install
npm run dev
```

Open the local URL displayed by Vite, usually:

```text
http://localhost:5173
```

The frontend connects to the deployed AWS API.

## 🔗 API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/requests` | Retrieve community requests |
| POST | `/requests` | Submit a new request |
| PATCH | `/requests/{id}/fulfill` | Mark a request as fulfilled |
| POST | `/analyze` | Analyze a request using AI |

## 🗺️ Location and Privacy

The map uses OpenStreetMap data to display approximate locations based on submitted location names. Map markers should not be treated as precise addresses.

## 🔮 Future Improvements

- Volunteer registration and authentication.
- Direct coordination between volunteers and requesters.
- Verified requests to reduce misuse.
- Notifications for high-priority requests.
- Improved location accuracy and filtering.
- Support for more communities and regions.

## ❤️ Social Impact

WinterAid aims to make community relief more organized, accessible, and responsive.

By combining cloud infrastructure, AI-assisted prioritization, and an interactive map, the platform helps volunteers focus their attention on people who may need assistance most urgently.

**Built with ❤️ for Winter Hacks.**