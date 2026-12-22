NoteFlow — AI Personal Organizer

NoteFlow is a clean, lightweight React application that transforms messy meeting notes, voice-note dumps, and brain dumps into structured summaries and prioritized action items using the Gemini API.

Built as a mini-project for the Junior Developer role at The Innoverse.

Live Demo & Features

Capture Messy Notes: Paste raw notes or use one-click Quick-Load Samples (Meeting Notes, Voice Note Dump, Study / Project Plan).

AI Extraction (Structured JSON): Uses the Gemini API (gemini-3.5-flash-lite) with JSON schema enforcement to extract a title, concise summary, project category (Work, Study, Personal, Side Project), and actionable tasks with owners, due dates, and priorities.

Top Focus Today: Automatically surfaces your top 3 highest-priority open tasks at the top of the dashboard.

Action Hub & Notes History:

Toggle tasks between open/done, edit tasks inline, add manual tasks, or delete tasks/notes.

Filter by Status, Priority, and Project.

View the original note summary and linked task completion progress under Notes History.

Local Persistence: Automatically saves notes and tasks in localStorage so your data survives page refreshes.

Tech Stack

Frontend: React (single-file architecture in src/App.jsx), Vite

Styling: Tailwind CSS v4 (@tailwindcss/vite)

Icons: Lucide React

AI: Google Gemini API (v1beta/models/gemini-3.5-flash-lite:generateContent)

Deployment: Vercel

Getting Started (Local Setup)

1. Clone the repository

git clone https://github.com/Lloyd-max/NoteFlow.git
cd NoteFlow/noteflow

2. Install dependencies

npm install

3. Configure your Gemini API key

Create a .env file inside the noteflow/ folder (never commit this file to Git):

VITE_GEMINI_API_KEY=your_gemini_api_key_here

4. Run the development server

npm run dev

Open the local URL shown in your terminal (typically http://localhost:5173).

Deploying to Vercel

Push your repository to GitHub.

Import the project in Vercel and set the Root Directory to noteflow (if applicable).

Add the environment variable under Project Settings → Environment Variables:

Name: VITE_GEMINI_API_KEY

Value: your Gemini API key

Deploy (or Redeploy after adding/updating the variable, since Vite injects VITE_* variables at build time).

Project Decisions & Engineering Notes

Single-File Component Structure: Keeping the core UI components and Gemini helper inside App.jsx made the 6–8 hour build easy to read, reason about, and review without unnecessary boilerplate.

Structured JSON Output: Using responseMimeType: 'application/json' and a strict responseSchema keeps AI responses predictable, with fallback normalization in JavaScript so the UI never breaks on unexpected values.

Zero-Backend Simplicity: Using localStorage and client-side API calls kept deployment fast and self-contained for the mini-project scope.

How AI Was Used

Brainstorming the two-column layout, sample note scenarios, and structured task schema.

Generating the initial React + Tailwind CSS scaffolding for NoteFlow.

Debugging Tailwind v4/PostCSS setup issues, cleaning up Git secret-scanning history, and inspecting network errors on the Gemini API endpoint.

One Mistake AI Made (and How I Fixed It)

During development and deployment, clicking Organize with AI returned a 404 error from the Gemini API:

The Mistake: The AI-generated code hardcoded the older models/gemini-2.5-flash endpoint, and when troubleshooting the 404, AI initially blamed the modern AQ. authentication key format and suggested generating a legacy AIza... key (which Google AI Studio no longer issues).

How I Fixed It: I checked the exact JSON error body in Chrome DevTools (Network → Response), which revealed that models/gemini-2.5-flash is no longer available to new users and recommended updating to models/gemini-3.5-flash-lite. Updating the model ID in extractNoteWithGemini() and redeploying to Vercel resolved the issue immediately.

Security Note

.env is excluded via .gitignore so API keys are not committed to source control.

For production apps with public traffic, API calls should be proxied through a backend or serverless function so keys are not exposed in the browser bundle.

Future Improvements

Move the Gemini API call into a Vercel Serverless Function (/api/organize) so the API key stays completely server-side.

Add a dark mode toggle and keyboard shortcuts for faster capture.

Add export options (Markdown / CSV) for action items and meeting summaries.

Add optional cloud sync (e.g., Supabase or Firebase) alongside localStorage.