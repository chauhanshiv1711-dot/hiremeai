import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Bot,
  Check,
  Copy,
  MessageSquare,
  PanelLeft,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const STORAGE_KEY = "hiremeai_chats_v1";

const STARTER_PROMPTS = [
  {
    title: "Technical skills & stack",
    subtitle: "What technologies does Shiv know?",
    prompt: "Summarize Shiv Raj Singh's technical skills and tools.",
  },
  {
    title: "Projects deep-dive",
    subtitle: "Skill Swap & Algo Viz",
    prompt: "Tell me about the projects Shiv has built and what they do.",
  },
  {
    title: "Education & achievements",
    subtitle: "Degree, academics & hackathons",
    prompt: "What is Shiv's educational background and key achievements?",
  },
  {
    title: "Internship readiness",
    subtitle: "Why hire him as an intern?",
    prompt: "Why would Shiv be a strong candidate for a software engineering internship?",
  },
];

function createNewChat() {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    title: "New chat",
    messages: [],
    createdAt: Date.now(),
  };
}

function renderInlineBold(text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedMessage({ content }) {
  const lines = content.split("\n");
  const blocks = [];
  let listItems = [];

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: "ul", items: listItems });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }
    if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ""));
    } else {
      flushList();
      blocks.push({ type: "p", text: line });
    }
  }
  flushList();

  return (
    <div className="assistant-text">
      {blocks.map((block, idx) =>
        block.type === "ul" ? (
          <ul key={idx}>
            {block.items.map((item, itemIdx) => (
              <li key={itemIdx}>{renderInlineBold(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={idx}>{renderInlineBold(block.text)}</p>
        )
      )}
    </div>
  );
}

export default function App() {
  const [chats, setChats] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [createNewChat()];
  });

  const [activeChatId, setActiveChatId] = useState(() => chats[0]?.id);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [copiedId, setCopiedId] = useState(null);
  const [backendStatus, setBackendStatus] = useState("checking");
  const [candidateInfo, setCandidateInfo] = useState(null);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || chats[0],
    [chats, activeChatId]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    } catch {
      // ignore storage errors
    }
  }, [chats]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages?.length, loading]);

  useEffect(() => {
    let cancelled = false;
    async function checkBackend() {
      try {
        const res = await fetch(`${API_BASE_URL}/`);
        if (!res.ok) throw new Error("Backend error");
        if (!cancelled) setBackendStatus("online");

        const candRes = await fetch(`${API_BASE_URL}/candidate`);
        if (candRes.ok && !cancelled) {
          const data = await candRes.json();
          setCandidateInfo(data);
        }
      } catch {
        if (!cancelled) setBackendStatus("offline");
      }
    }
    checkBackend();
    return () => {
      cancelled = true;
    };
  }, []);

  const adjustTextareaHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  };

  const handleNewChat = () => {
    const fresh = createNewChat();
    setChats((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    setError("");
    setInput("");
  };

  const handleDeleteChat = (e, chatId) => {
    e.stopPropagation();
    setChats((prev) => {
      const remaining = prev.filter((c) => c.id !== chatId);
      if (remaining.length === 0) {
        const fresh = createNewChat();
        setActiveChatId(fresh.id);
        return [fresh];
      }
      if (chatId === activeChatId) {
        setActiveChatId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleCopy = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const sendMessage = async (questionText) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading || !activeChat) return;

    setError("");
    const userMsg = {
      id: `${Date.now()}-user`,
      role: "user",
      content: trimmed,
    };

    const targetChatId = activeChat.id;
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== targetChatId) return c;
        const isFirst = c.messages.length === 0;
        return {
          ...c,
          title: isFirst
            ? trimmed.slice(0, 36) + (trimmed.length > 36 ? "..." : "")
            : c.title,
          messages: [...c.messages, userMsg],
        };
      })
    );

    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });

      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }

      const data = await res.json();
      setBackendStatus("online");

      const assistantMsg = {
        id: `${Date.now()}-assistant`,
        role: "assistant",
        content: data.answer || "No response received.",
      };

      setChats((prev) =>
        prev.map((c) =>
          c.id === targetChatId
            ? { ...c, messages: [...c.messages, assistantMsg] }
            : c
        )
      );
    } catch (err) {
      setError(
        `Could not reach backend at ${API_BASE_URL}. Make sure FastAPI is running (${err.message}).`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "" : "collapsed"}`}>
        <div className="sidebar-top">
          <button className="new-chat-btn" onClick={handleNewChat}>
            <Plus size={16} />
            <span>New chat</span>
          </button>
          <button
            className="icon-btn"
            onClick={() => setSidebarOpen(false)}
            title="Close sidebar"
          >
            <PanelLeft size={18} />
          </button>
        </div>

        <div className="sidebar-section-label">Conversations</div>
        <div className="chat-list">
          {chats.map((chat) => (
            <div
              key={chat.id}
              className={`chat-item ${chat.id === activeChat?.id ? "active" : ""}`}
              onClick={() => setActiveChatId(chat.id)}
            >
              <div className="chat-item-title">
                <MessageSquare size={14} />
                <span>{chat.title}</span>
              </div>
              <button
                className="chat-delete-btn"
                onClick={(e) => handleDeleteChat(e, chat.id)}
                title="Delete chat"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div className="sidebar-footer">
          <div className="candidate-card">
            <div className="candidate-header">
              <span className="candidate-name">
                {candidateInfo?.name || "Shiv Raj Singh"}
              </span>
              <span className="status-pill">
                <span className={`status-dot ${backendStatus}`} />
                {backendStatus === "online"
                  ? "Connected"
                  : backendStatus === "offline"
                  ? "Offline"
                  : "Checking"}
              </span>
            </div>
            <div className="candidate-meta">
              {candidateInfo?.skills?.length
                ? `${candidateInfo.skills.slice(0, 4).join(" · ")}`
                : "Resume Interview Assistant"}
            </div>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="top-bar">
          <div className="top-bar-left">
            {!sidebarOpen && (
              <button
                className="icon-btn"
                onClick={() => setSidebarOpen(true)}
                title="Open sidebar"
              >
                <PanelLeft size={18} />
              </button>
            )}
            <div className="model-badge">
              <span>HireMeAI</span>
              <span className="model-badge-sub">
                · {candidateInfo?.name || "Shiv Raj Singh"}
              </span>
            </div>
          </div>
        </header>

        <div className="messages-scroll">
          {activeChat?.messages.length === 0 ? (
            <div className="empty-state">
              <div className="empty-logo">
                <Sparkles size={22} />
              </div>
              <h1 className="empty-title">Ask anything about Shiv Raj Singh</h1>
              <p className="empty-subtitle">
                Interview the AI candidate assistant powered by Shiv&apos;s parsed
                resume. Ask about skills, projects, education, or role fit.
              </p>
              <div className="starter-grid">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    className="starter-card"
                    onClick={() => sendMessage(item.prompt)}
                  >
                    <div className="starter-card-title">{item.title}</div>
                    <div className="starter-card-sub">{item.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="messages-inner">
              {activeChat?.messages.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="message-row user">
                    <div className="user-bubble">{msg.content}</div>
                  </div>
                ) : (
                  <div key={msg.id} className="message-row assistant">
                    <div className="assistant-avatar">
                      <Bot size={17} />
                    </div>
                    <div className="assistant-content-wrap">
                      <FormattedMessage content={msg.content} />
                      <div className="message-actions">
                        <button
                          className="copy-btn"
                          onClick={() => handleCopy(msg.content, msg.id)}
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check size={13} />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={13} />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              )}

              {loading && (
                <div className="message-row assistant">
                  <div className="assistant-avatar">
                    <Bot size={17} />
                  </div>
                  <div className="typing-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {error && <div className="error-banner">{error}</div>}

        <div className="composer-wrap">
          <div className="composer-box">
            <textarea
              ref={textareaRef}
              className="composer-textarea"
              rows={1}
              placeholder="Message HireMeAI about Shiv's resume..."
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                adjustTextareaHeight();
              }}
              onKeyDown={handleKeyDown}
            />
            <button
              className="send-btn"
              disabled={!input.trim() || loading}
              onClick={() => sendMessage(input)}
              title="Send message"
            >
              <ArrowUp size={18} />
            </button>
          </div>
          <div className="composer-hint">
            Answers are grounded in Shiv Raj Singh&apos;s resume via FastAPI + Groq.
          </div>
        </div>
      </main>
    </div>
  );
}
