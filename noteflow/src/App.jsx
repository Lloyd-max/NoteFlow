import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Circle,
  Trash2,
  Plus,
  Calendar,
  User,
  Tag,
  FileText,
  ListTodo,
  AlertCircle,
  Loader2,
  Edit3,
  Check,
  X,
  Flame,
  RotateCcw,
  Filter
} from 'lucide-react';

// ============================================================================
// Sample Notes for One-Click Testing (also great for your GitHub repo samples)
// ============================================================================
const SAMPLE_NOTES = [
  {
    id: 'sample-meeting',
    label: 'Meeting Notes',
    projectHint: 'Work',
    text: `Product sync - Tuesday morning
Attendees: Sarah, David, Me
- Homepage redesign is almost done. Sarah will share the updated Figma link by Wednesday afternoon so we can review.
- Login API was timing out for some users on mobile. David is looking into the Redis cache issue and needs to push a hotfix before Friday.
- Need to write release notes for v2.4 and send the staging link to the QA team — I'll handle that tomorrow.
- Also remember to book a quick retro session for next Monday morning.
- Low priority: clean up the old Slack channels when we get a chance.`
  },
  {
    id: 'sample-voice',
    label: 'Voice Note Dump',
    projectHint: 'Personal',
    text: `Okay quick brain dump while walking back... um, I really need to renew my driver's license before the end of the month, keep forgetting. Also call the dentist to move next week's appointment to Thursday afternoon. For the house, buy lightbulbs and coffee beans on the way home today. Oh and text Mark to confirm if we're still meeting for Saturday morning run at 7am. Almost forgot, check my daughter's school newsletter for the permission slip deadline — think it's due this Friday.`
  },
  {
    id: 'sample-study',
    label: 'Study / Project Plan',
    projectHint: 'Study',
    text: `Mini-project submission checklist for The Innoverse:
Main goal is a clean, working AI organiser in React that shows problem solving and creativity.
- First, finalize the README explaining decisions made, how AI was used, one mistake AI made and how I fixed it, and future improvements. Need to finish this by Thursday evening.
- Record a quick 2-minute demo video walking through pasting messy notes and using the dashboard.
- Test the app on all 3 sample note sets and double-check no API keys are committed to GitHub.
- Push final code to the public repo and submit the link before Sunday 5pm.
- Maybe add a dark mode toggle later if there's extra time.`
  }
];

const PRIORITY_ORDER = { High: 0, Medium: 1, Low: 2 };
const PRIORITY_OPTIONS = ['All', 'High', 'Medium', 'Low'];
const STATUS_OPTIONS = ['All', 'Open', 'Done'];
const PROJECT_OPTIONS = ['Work', 'Study', 'Personal', 'Side Project'];

// ============================================================================
// Helper: Call Gemini API with Structured JSON Output & Exponential Backoff
// ============================================================================
async function extractNoteWithGemini(rawText) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';
  if (!apiKey) {
    throw new Error('Missing VITE_GEMINI_API_KEY. Add it to your .env file and restart Vite.');
  }

  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

  const systemPrompt = `You are NoteFlow, a crisp, practical AI personal organizer.
Your job is to take messy notes, meeting transcripts, or voice-note dumps and turn them into structured data.
- Generate a short, clear title.
- Write a concise 2-3 sentence summary capturing the essence of the note.
- Infer the best project category from: "Work", "Study", "Personal", or "Side Project".
- Extract concrete, actionable tasks. For each task:
  - "task": clear action verb + what to do
  - "owner": person's name if mentioned, otherwise "Me"
  - "dueDate": due date/day string if mentioned (e.g., "Friday", "Tomorrow", "End of month"), otherwise "No due date"
  - "priority": "High", "Medium", or "Low" inferred from urgency, deadlines, and impact.`;

  const payload = {
    contents: [
      {
        parts: [{ text: `Please organize the following note:\n\n${rawText}` }]
      }
    ],
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          summary: { type: 'STRING' },
          project: { type: 'STRING' },
          actionItems: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                task: { type: 'STRING' },
                owner: { type: 'STRING' },
                dueDate: { type: 'STRING' },
                priority: { type: 'STRING' }
              },
              required: ['task', 'owner', 'dueDate', 'priority']
            }
          }
        },
        required: ['title', 'summary', 'project', 'actionItems']
      }
    }
  };

  let delay = 1000;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        if (response.status === 429 && attempt < 2) {
          await new Promise((res) => setTimeout(res, delay));
          delay *= 2;
          continue;
        }
        throw new Error(`API returned status ${response.status}`);
      }

      const result = await response.json();
      const textContent = result?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!textContent) {
        throw new Error('AI returned an empty response. Please try again.');
      }

      const parsed = JSON.parse(textContent);

      const normalizedProject = PROJECT_OPTIONS.includes(parsed.project)
        ? parsed.project
        : 'Personal';

      const normalizedItems = Array.isArray(parsed.actionItems)
        ? parsed.actionItems.map((item) => ({
            task: item.task || 'Untitled task',
            owner: item.owner || 'Me',
            dueDate: item.dueDate || 'No due date',
            priority: ['High', 'Medium', 'Low'].includes(item.priority)
              ? item.priority
              : 'Medium'
          }))
        : [];

      return {
        title: parsed.title || 'Untitled Note',
        summary: parsed.summary || 'No summary generated.',
        project: normalizedProject,
        actionItems: normalizedItems
      };
    } catch (err) {
      if (attempt === 2) {
        throw err;
      }
      await new Promise((res) => setTimeout(res, delay));
      delay *= 2;
    }
  }
}

// ============================================================================
// UI Badge Helpers
// ============================================================================
function PriorityBadge({ priority }) {
  const styles = {
    High: 'bg-rose-50 text-rose-700 border-rose-200',
    Medium: 'bg-amber-50 text-amber-700 border-amber-200',
    Low: 'bg-slate-100 text-slate-600 border-slate-200'
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
        styles[priority] || styles.Medium
      }`}
    >
      {priority}
    </span>
  );
}

function ProjectBadge({ project }) {
  const styles = {
    Work: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Study: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Personal: 'bg-sky-50 text-sky-700 border-sky-200',
    'Side Project': 'bg-purple-50 text-purple-700 border-purple-200'
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${
        styles[project] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      <Tag className="w-3 h-3" />
      {project}
    </span>
  );
}

// ============================================================================
// Component: Top Focus Today Card (Top 3 highest-priority open tasks)
// ============================================================================
function TopFocusCard({ tasks, onToggleTask }) {
  const topTasks = useMemo(() => {
    return tasks
      .filter((t) => !t.done)
      .sort((a, b) => (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9))
      .slice(0, 3);
  }, [tasks]);

  if (topTasks.length === 0) return null;

  return (
    <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-2xl p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <div className="p-1.5 bg-amber-400/20 rounded-lg text-amber-300 shrink-0">
          <Flame className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-white">Top Focus Today</h2>
          <p className="text-xs text-slate-300">Your top {topTasks.length} highest-priority open tasks</p>
        </div>
      </div>

      <div className="space-y-2">
        {topTasks.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-3 bg-white/10 hover:bg-white/15 transition-colors rounded-xl p-3"
          >
            <button
              onClick={() => onToggleTask(item.id)}
              className="mt-0.5 text-indigo-200 hover:text-emerald-300 transition-colors shrink-0"
              aria-label={`Mark "${item.task}" as done`}
            >
              <Circle className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white leading-snug">{item.task}</p>
              <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> {item.dueDate}
                </span>
                <span className="text-white/30">•</span>
                <span>{item.project}</span>
                {item.owner && item.owner !== 'Me' && (
                  <>
                    <span className="text-white/30">•</span>
                    <span>Owner: {item.owner}</span>
                  </>
                )}
              </div>
            </div>
            <span
              className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full ${
                item.priority === 'High'
                  ? 'bg-rose-500/30 text-rose-200 border border-rose-400/30'
                  : item.priority === 'Medium'
                  ? 'bg-amber-500/30 text-amber-200 border border-amber-400/30'
                  : 'bg-white/15 text-slate-200'
              }`}
            >
              {item.priority}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// Component: Individual Task Row with Inline Edit & Toggle
// ============================================================================
function TaskItem({ task, onToggle, onDelete, onUpdate }) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState({
    task: task.task,
    owner: task.owner,
    dueDate: task.dueDate,
    priority: task.priority,
    project: task.project
  });

  const handleSave = () => {
    if (!draft.task.trim()) return;
    onUpdate(task.id, {
      ...draft,
      task: draft.task.trim(),
      owner: draft.owner.trim() || 'Me',
      dueDate: draft.dueDate.trim() || 'No due date'
    });
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div className="bg-slate-50 border border-indigo-200 rounded-xl p-3.5 space-y-2.5">
        <input
          type="text"
          value={draft.task}
          onChange={(e) => setDraft({ ...draft, task: e.target.value })}
          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Task description"
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input
            type="text"
            value={draft.owner}
            onChange={(e) => setDraft({ ...draft, owner: e.target.value })}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="Owner"
          />
          <input
            type="text"
            value={draft.dueDate}
            onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="Due date"
          />
          <select
            value={draft.priority}
            onChange={(e) => setDraft({ ...draft, priority: e.target.value })}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select
            value={draft.project}
            onChange={(e) => setDraft({ ...draft, project: e.target.value })}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {PROJECT_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            onClick={() => setIsEditing(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <X className="w-3.5 h-3.5" /> Cancel
          </button>
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
          >
            <Check className="w-3.5 h-3.5" /> Save
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group flex items-start gap-3 p-3.5 rounded-xl border transition-all ${
        task.done
          ? 'bg-slate-50/70 border-slate-200/70 opacity-70'
          : 'bg-white border-slate-200 hover:border-indigo-200 hover:shadow-xs'
      }`}
    >
      <button
        onClick={() => onToggle(task.id)}
        className={`mt-0.5 shrink-0 transition-colors ${
          task.done ? 'text-emerald-600' : 'text-slate-300 hover:text-indigo-600'
        }`}
        aria-label={task.done ? 'Mark as open' : 'Mark as done'}
      >
        {task.done ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
      </button>

      <div className="flex-1 min-w-0">
        <p
          className={`text-sm font-medium leading-snug ${
            task.done ? 'line-through text-slate-500' : 'text-slate-900'
          }`}
        >
          {task.task}
        </p>

        <div className="flex flex-wrap items-center gap-2 mt-2">
          <PriorityBadge priority={task.priority} />
          <ProjectBadge project={task.project} />
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <User className="w-3 h-3" /> {task.owner}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Calendar className="w-3 h-3" /> {task.dueDate}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
        <button
          onClick={() => {
            setDraft({
              task: task.task,
              owner: task.owner,
              dueDate: task.dueDate,
              priority: task.priority,
              project: task.project
            });
            setIsEditing(true);
          }}
          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
          aria-label="Edit task"
        >
          <Edit3 className="w-4 h-4" />
        </button>
        <button
          onClick={() => onDelete(task.id)}
          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
          aria-label="Delete task"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// Component: Left Column - Paste Note & AI Input Panel
// ============================================================================
function NoteInputPanel({ inputText, setInputText, onOrganize, isLoading, error, onClearError }) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 min-w-0">
      <div>
        <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
          Capture Messy Notes
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Paste meeting notes, voice transcripts, or rough brain dumps. AI extracts a summary and action items automatically.
        </p>
      </div>

      {/* Quick-Load Sample Buttons */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
          Quick-load a sample
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {SAMPLE_NOTES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                setInputText(sample.text);
                onClearError();
              }}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 rounded-lg transition-colors text-center whitespace-nowrap"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {/* Textarea */}
      <div>
        <textarea
          value={inputText}
          onChange={(e) => {
            setInputText(e.target.value);
            if (error) onClearError();
          }}
          rows={9}
          placeholder="Paste your messy note here... e.g. 'Sync with Sarah: send updated deck by Friday, fix login bug ASAP...'"
          className="w-full p-3.5 text-sm text-slate-800 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white resize-y transition-all"
        />
      </div>

      {/* Friendly Error Banner */}
      {error && (
        <div className="flex items-start gap-2.5 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="flex-1">{error}</p>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        <button
          onClick={onOrganize}
          disabled={isLoading || !inputText.trim()}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-xl shadow-xs transition-all"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Organizing with AI...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Organize with AI
            </>
          )}
        </button>

        {inputText && !isLoading && (
          <button
            onClick={() => {
              setInputText('');
              onClearError();
            }}
            className="p-2.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors shrink-0"
            title="Clear input"
            aria-label="Clear input"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        )}
      </div>
    </section>
  );
}

// ============================================================================
// Component: Notes History View
// ============================================================================
function NotesHistory({ notes, tasks, onDeleteNote }) {
  if (notes.length === 0) {
    return (
      <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
        <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <p className="text-sm font-medium text-slate-700">No notes processed yet</p>
        <p className="text-xs text-slate-500 mt-1">
          Paste a note on the left or click a sample button to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {notes.map((note) => {
        const linkedTasks = tasks.filter((t) => t.noteId === note.id);
        const doneCount = linkedTasks.filter((t) => t.done).length;

        return (
          <article
            key={note.id}
            className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <ProjectBadge project={note.project} />
                  <span className="text-xs text-slate-400">
                    {new Date(note.createdAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900">{note.title}</h3>
              </div>

              <button
                onClick={() => onDeleteNote(note.id)}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
                title="Delete note and its tasks"
                aria-label="Delete note"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 rounded-xl p-3">
              {note.summary}
            </p>

            <div className="pt-1">
              <p className="text-xs font-medium text-slate-500 mb-2">
                Extracted action items ({doneCount}/{linkedTasks.length} done)
              </p>
              {linkedTasks.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No action items remaining from this note.</p>
              ) : (
                <ul className="space-y-1.5">
                  {linkedTasks.map((t) => (
                    <li key={t.id} className="flex items-center gap-2 text-xs text-slate-700">
                      {t.done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                      )}
                      <span className={t.done ? 'line-through text-slate-400' : ''}>{t.task}</span>
                      <span className="text-slate-400 ml-auto shrink-0">{t.dueDate}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

// ============================================================================
// Main Application Component
// ============================================================================
export default function App() {
  const [notes, setNotes] = useState(() => {
    try {
      const saved = localStorage.getItem('noteflow_notes');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [tasks, setTasks] = useState(() => {
    try {
      const saved = localStorage.getItem('noteflow_tasks');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('tasks');

  // Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [projectFilter, setProjectFilter] = useState('All');

  // Quick manual task state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState('Medium');
  const [newTaskProject, setNewTaskProject] = useState('Personal');
  const [newTaskDue, setNewTaskDue] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('noteflow_notes', JSON.stringify(notes));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem('noteflow_tasks', JSON.stringify(tasks));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [tasks]);

  const handleOrganize = async () => {
    if (!inputText.trim()) return;
    setIsLoading(true);
    setError('');

    try {
      const result = await extractNoteWithGemini(inputText.trim());
      const noteId = `note-${Date.now()}`;

      const newNote = {
        id: noteId,
        title: result.title,
        summary: result.summary,
        project: result.project,
        rawText: inputText.trim(),
        createdAt: new Date().toISOString()
      };

      const extractedTasks = result.actionItems.map((item, idx) => ({
        id: `task-${Date.now()}-${idx}`,
        noteId,
        task: item.task,
        owner: item.owner,
        dueDate: item.dueDate,
        priority: item.priority,
        project: result.project,
        done: false
      }));

      setNotes((prev) => [newNote, ...prev]);
      setTasks((prev) => [...extractedTasks, ...prev]);
      setInputText('');
      setActiveTab('tasks');
    } catch (err) {
      setError(
        err.message ||
          'Something went wrong while organizing your note. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleTask = (id) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
    );
  };

  const handleDeleteTask = (id) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const handleUpdateTask = (id, updatedFields) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updatedFields } : t))
    );
  };

  const handleAddManualTask = (e) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;

    const manualTask = {
      id: `task-${Date.now()}`,
      noteId: null,
      task: newTaskText.trim(),
      owner: 'Me',
      dueDate: newTaskDue.trim() || 'No due date',
      priority: newTaskPriority,
      project: newTaskProject,
      done: false
    };

    setTasks((prev) => [manualTask, ...prev]);
    setNewTaskText('');
    setNewTaskDue('');
    setShowAddForm(false);
  };

  const handleDeleteNote = (noteId) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    setTasks((prev) => prev.filter((t) => t.noteId !== noteId));
  };

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (statusFilter === 'Open' && t.done) return false;
        if (statusFilter === 'Done' && !t.done) return false;
        if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
        if (projectFilter !== 'All' && t.project !== projectFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9);
      });
  }, [tasks, statusFilter, priorityFilter, projectFilter]);

  const openCount = tasks.filter((t) => !t.done).length;
  const doneCount = tasks.filter((t) => t.done).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight leading-none text-slate-900">
                NoteFlow
              </h1>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                AI Personal Organizer
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 whitespace-nowrap">
              {openCount} Open
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 whitespace-nowrap">
              {doneCount} Done
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 whitespace-nowrap">
              {notes.length} {notes.length === 1 ? 'Note' : 'Notes'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Two-Column Layout */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Paste Note & AI Input */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 min-w-0">
            <NoteInputPanel
              inputText={inputText}
              setInputText={setInputText}
              onOrganize={handleOrganize}
              isLoading={isLoading}
              error={error}
              onClearError={() => setError('')}
            />
          </div>

          {/* Right Column: Unified Action Hub & Notes History */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            <TopFocusCard tasks={tasks} onToggleTask={handleToggleTask} />

            {/* Tab Switcher + Quick Add */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex p-1 bg-slate-200/70 rounded-xl">
                <button
                  onClick={() => setActiveTab('tasks')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium rounded-lg transition-all ${
                    activeTab === 'tasks'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListTodo className="w-4 h-4" />
                  Action Items
                  <span className="ml-1 text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {tasks.length}
                  </span>
                </button>
                <button
                  onClick={() => setActiveTab('history')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium rounded-lg transition-all ${
                    activeTab === 'history'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  Notes History
                  <span className="ml-1 text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {notes.length}
                  </span>
                </button>
              </div>

              {activeTab === 'tasks' && (
                <button
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Task
                </button>
              )}
            </div>

            {/* Active Tab Content */}
            {activeTab === 'tasks' ? (
              <div className="space-y-4">
                {showAddForm && (
                  <form
                    onSubmit={handleAddManualTask}
                    className="bg-white border border-indigo-200 rounded-2xl p-4 shadow-xs space-y-3"
                  >
                    <input
                      type="text"
                      value={newTaskText}
                      onChange={(e) => setNewTaskText(e.target.value)}
                      placeholder="What needs to get done?"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                      autoFocus
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={newTaskPriority}
                        onChange={(e) => setNewTaskPriority(e.target.value)}
                        className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="High">High Priority</option>
                        <option value="Medium">Medium Priority</option>
                        <option value="Low">Low Priority</option>
                      </select>
                      <select
                        value={newTaskProject}
                        onChange={(e) => setNewTaskProject(e.target.value)}
                        className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {PROJECT_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={newTaskDue}
                        onChange={(e) => setNewTaskDue(e.target.value)}
                        placeholder="Due date (optional)"
                        className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!newTaskText.trim()}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 rounded-lg transition-colors"
                      >
                        Add Task
                      </button>
                    </div>
                  </form>
                )}

                {/* Filters Bar */}
                <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 px-1">
                    <Filter className="w-3.5 h-3.5" /> Filter:
                  </span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-2.5 py-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    aria-label="Filter by status"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        Status: {s}
                      </option>
                    ))}
                  </select>
                  <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    className="px-2.5 py-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    aria-label="Filter by priority"
                  >
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        Priority: {p}
                      </option>
                    ))}
                  </select>
                  <select
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    className="px-2.5 py-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    aria-label="Filter by project"
                  >
                    <option value="All">Project: All</option>
                    {PROJECT_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        Project: {p}
                      </option>
                    ))}
                  </select>

                  {(statusFilter !== 'All' || priorityFilter !== 'All' || projectFilter !== 'All') && (
                    <button
                      onClick={() => {
                        setStatusFilter('All');
                        setPriorityFilter('All');
                        setProjectFilter('All');
                      }}
                      className="ml-auto text-xs font-medium text-indigo-600 hover:underline px-1"
                    >
                      Reset
                    </button>
                  )}
                </div>

                {/* Task List */}
                {filteredTasks.length === 0 ? (
                  <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
                    <ListTodo className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">
                      {tasks.length === 0 ? 'Your action hub is empty' : 'No tasks match your filters'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {tasks.length === 0
                        ? 'Try clicking a quick-load sample on the left and hitting "Organize with AI".'
                        : 'Try clearing a filter to see more tasks.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        onToggle={handleToggleTask}
                        onDelete={handleDeleteTask}
                        onUpdate={handleUpdateTask}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <NotesHistory
                notes={notes}
                tasks={tasks}
                onDeleteNote={handleDeleteNote}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
