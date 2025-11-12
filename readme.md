# Project Setup

## Prerequisites
- Node.js installed

## Setup Instructions

### 1. Backend Setup
```bash
cd backend
npm install
```

Create a `.env` file in the `backend` directory:
```
GEMINI_API_KEY=your_gemini_api_key_here
```

Start the backend:
```bash
npm start
```

### 2. MCP Server Setup
```bash
cd mcp-server
npm install
npm start
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

## Running the Project
1. Start the backend server
2. Start the MCP server
3. Start the frontend development server
4. Open your browser to the URL shown by the frontend dev server