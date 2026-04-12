import React, { useState, useEffect, useCallback, useRef } from "react";
import styled from "styled-components";
import confetti from "canvas-confetti";

function getSlug() {
  const path = window.location.pathname.slice(1);
  return path || null;
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function startDay(year, month) {
  const d = new Date(year, month, 1).getDay();
  return (d + 6) % 7; // Monday = 0
}

function fmt(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function fmtDisplay(dateStr) {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

// --- App ---

export default function App() {
  const slug = getSlug();
  if (!slug) return <HomePage />;
  return <EventPage slug={slug} />;
}

// --- Home ---

function HomePage() {
  const [creating, setCreating] = useState(false);

  async function create() {
    setCreating(true);
    const res = await fetch("/api/events", { method: "POST" });
    const { slug } = await res.json();
    window.location.href = `/${slug}`;
  }

  return (
    <Center>
      <HomeWrap>
        <Logo>Scheduler</Logo>
        <Tagline>Find a date that works for everyone</Tagline>
        <Btn onClick={create} disabled={creating} style={{ marginTop: 8 }}>
          {creating ? "..." : "Create Event"}
        </Btn>
      </HomeWrap>
    </Center>
  );
}

// --- Event Page ---

function EventPage({ slug }) {
  const [name, setName] = useState(
    () => localStorage.getItem("scheduler_name") || ""
  );
  const [nameSet, setNameSet] = useState(
    () => !!localStorage.getItem("scheduler_name")
  );
  const [nameInput, setNameInput] = useState("");
  const [selectedDates, setSelectedDates] = useState(new Set());
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);
  const [title, setTitle] = useState("");
  const titleTimer = useRef(null);

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const load = useCallback(async () => {
    const res = await fetch(`/api/events/${slug}`);
    if (!res.ok) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    const data = await res.json();
    setTitle(data.event.title || "");
    setResponses(data.responses);
    if (name) {
      setSelectedDates(
        new Set(data.responses.filter((r) => r.name === name).map((r) => r.date))
      );
    }
    setLoading(false);
  }, [slug, name]);

  useEffect(() => {
    load();
  }, [load]);

  function submitName() {
    const n = nameInput.trim();
    if (!n) return;
    localStorage.setItem("scheduler_name", n);
    setName(n);
    setNameSet(true);
  }

  async function toggle(dateStr, e) {
    if (!name) return;
    const next = new Set(selectedDates);
    const adding = !next.has(dateStr);
    if (adding) next.add(dateStr);
    else next.delete(dateStr);
    if (adding && e) {
      const rect = e.currentTarget.getBoundingClientRect();
      confetti({
        particleCount: 80,
        spread: 60,
        origin: {
          x: (rect.left + rect.width / 2) / window.innerWidth,
          y: (rect.top + rect.height / 2) / window.innerHeight,
        },
        disableForReducedMotion: true,
      });
    }
    setSelectedDates(next);
    await fetch(`/api/events/${slug}/respond`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, dates: [...next] }),
    });
    load();
  }

  function handleTitleChange(e) {
    const val = e.target.value;
    setTitle(val);
    if (titleTimer.current) clearTimeout(titleTimer.current);
    titleTimer.current = setTimeout(() => {
      fetch(`/api/events/${slug}/title`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: val }),
      });
    }, 500);
  }

  function copyLink() {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const isCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();

  function prevMonth() {
    if (isCurrentMonth) return;
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  }

  if (loading) return <Center><Fade>...</Fade></Center>;
  if (notFound) return <Center><Fade>Not found</Fade></Center>;

  if (!nameSet) {
    return (
      <CenterPage>
        <HomeWrap>
          <Instruction>What's your name?</Instruction>
          <NameInput
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitName()}
            placeholder="YOUR NAME"
            autoFocus
            autoComplete="off"
            data-1p-ignore
            data-lpignore="true"
          />
          <Btn onClick={submitName}>Continue</Btn>
        </HomeWrap>
      </CenterPage>
    );
  }

  // Build date → names map
  const dateMap = {};
  responses.forEach((r) => {
    if (!dateMap[r.date]) dateMap[r.date] = [];
    dateMap[r.date].push(r.name);
  });

  const days = daysInMonth(viewYear, viewMonth);
  const offset = startDay(viewYear, viewMonth);
  const monthLabel = new Date(viewYear, viewMonth).toLocaleDateString("en-US", {
    month: "long",
    ...(viewYear !== today.getFullYear() && { year: "numeric" }),
  });
  const todayStr = fmt(today.getFullYear(), today.getMonth(), today.getDate());

  const summary = Object.entries(dateMap)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

  return (
    <Page>
      <TopBar>
        <TitleInput
          value={title}
          onChange={handleTitleChange}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (titleTimer.current) clearTimeout(titleTimer.current);
              fetch(`/api/events/${slug}/title`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title }),
              });
              e.target.blur();
            }
          }}
          placeholder="EVENT NAME"
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
        />
        <Instruction>Choose dates that work for you</Instruction>
      </TopBar>

      <CalendarWrap>
        <MonthNav>
          <Arrow onClick={prevMonth} $disabled={isCurrentMonth}>&#x2190;</Arrow>
          <MonthLabel>{monthLabel}</MonthLabel>
          <Arrow onClick={nextMonth}>&#x2192;</Arrow>
        </MonthNav>

        <WeekRow>
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <WeekDay key={i}>{d}</WeekDay>
          ))}
        </WeekRow>

        <Grid>
          {Array.from({ length: offset }).map((_, i) => (
            <Cell key={`blank-${i}`} />
          ))}
          {Array.from({ length: days }).map((_, i) => {
            const day = i + 1;
            const dateStr = fmt(viewYear, viewMonth, day);
            const selected = selectedDates.has(dateStr);
            const others = (dateMap[dateStr] || []).filter((n) => n !== name);
            const past = dateStr < todayStr;

            return (
              <Cell key={day} onClick={(e) => !past && toggle(dateStr, e)} $past={past}>
                <DayNum $selected={selected} $past={past}>
                  {day}
                </DayNum>
                {others.length > 0 && <Dot>{others.length}</Dot>}
              </Cell>
            );
          })}
        </Grid>
      </CalendarWrap>

      {summary.length > 0 && (
        <Summary>
          {summary.map(([date, names]) => (
            <SummaryRow key={date}>
              <SDateRow>
                <SDate>{fmtDisplay(date)}</SDate>
                <SCount>{names.length}</SCount>
              </SDateRow>
              <SNames>{names.join(", ")}</SNames>
            </SummaryRow>
          ))}
        </Summary>
      )}
      <Footer>
        <CopyBtn onClick={copyLink}>{copied ? "Copied" : "Copy Link"}</CopyBtn>
      </Footer>
    </Page>
  );
}

// --- Styled ---

const Center = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100dvh;
  padding: 24px;
  overflow: hidden;
  position: fixed;
  inset: 0;
  @media (max-width: 600px) {
    align-items: flex-start;
    padding-top: 24px;
  }
`;

const HomeWrap = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  width: 100%;
  max-width: 400px;
`;

const Logo = styled.h1`
  font-size: 24px;
  font-weight: 600;
  text-align: center;
`;

const Tagline = styled.p`
  font-size: 16px;
  color: var(--fg-muted);
  text-align: center;
`;

const Btn = styled.button`
  background: var(--fg);
  border: none;
  border-radius: 8px;
  padding: 12px 32px;
  width: 100%;
  @media (min-width: 601px) {
    width: auto;
  }
  font-family: inherit;
  font-size: 16px;
  font-weight: 600;
  color: var(--bg);
  text-transform: uppercase;
  cursor: pointer;
  transition: opacity 0.15s, transform 0.15s;
  -webkit-tap-highlight-color: transparent;
  @media (hover: hover) {
    &:hover {
      opacity: 0.8;
    }
    &:hover:active {
      opacity: 0.6;
      transform: scale(0.98);
    }
  }
  &:active {
    opacity: 0.6;
    transform: scale(0.98);
  }
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

const NameInput = styled.input`
  border: 2px solid var(--border);
  border-radius: 8px;
  padding: 12px 16px;
  font-family: inherit;
  font-size: 18px;
  text-transform: uppercase;
  outline: none;
  width: 100%;
  text-align: center;
  background: var(--bg);
  color: var(--fg);
  &:focus {
    border-color: var(--fg);
  }
`;

const Fade = styled.p`
  color: var(--fg-muted);
  font-size: 16px;
`;

const CenterPage = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  padding: 24px 16px;
  @media (max-width: 600px) {
    align-items: flex-start;
  }
`;

const Page = styled.div`
  max-width: 400px;
  margin: 0 auto;
  padding: 40px 16px 64px;
`;

const TopBar = styled.div`
  text-align: center;
  margin-bottom: 20px;
`;

const TitleInput = styled.input`
  border: 2px solid var(--border);
  border-radius: 8px;
  padding: 12px 16px;
  font-family: inherit;
  font-size: 18px;
  font-weight: 600;
  text-transform: uppercase;
  outline: none;
  width: 100%;
  text-align: center;
  background: var(--bg);
  color: var(--fg);
  margin-bottom: 16px;
  &:focus {
    border-color: var(--fg);
  }
  &::placeholder {
    color: var(--fg-muted);
    font-weight: 400;
  }
`;

const Instruction = styled.span`
  font-size: 14px;
  font-weight: 400;
  color: var(--fg-muted);
`;

const Footer = styled.div`
  text-align: center;
  margin-top: 32px;
`;

const CopyBtn = styled.button`
  background: var(--fg);
  border: none;
  border-radius: 8px;
  padding: 12px 32px;
  width: 100%;
  @media (min-width: 601px) {
    width: auto;
  }
  font-family: inherit;
  font-size: 16px;
  font-weight: 600;
  color: var(--bg);
  text-transform: uppercase;
  cursor: pointer;
  transition: opacity 0.15s, transform 0.15s;
  -webkit-tap-highlight-color: transparent;
  @media (hover: hover) {
    &:hover {
      opacity: 0.8;
    }
    &:hover:active {
      opacity: 0.6;
      transform: scale(0.98);
    }
  }
  &:active {
    opacity: 0.6;
    transform: scale(0.98);
  }
`;

const CalendarWrap = styled.div`
  display: grid;
  grid-template-columns: repeat(7, minmax(38px, 1fr));
  column-gap: 12px;
  row-gap: 0;
  margin-bottom: 20px;
  user-select: none;
  -webkit-user-select: none;
`;

const MonthNav = styled.div`
  display: contents;
`;

const MonthLabel = styled.span`
  font-size: 16px;
  font-weight: 400;
  color: var(--fg);
  text-align: center;
  grid-column: 2 / 7;
  user-select: none;
  -webkit-user-select: none;
  margin-bottom: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const Arrow = styled.button`
  background: none;
  border: none;
  font-family: inherit;
  font-size: 20px;
  font-weight: 400;
  cursor: pointer;
  padding: 4px 0;
  color: var(--fg);
  visibility: ${(p) => (p.$disabled ? "hidden" : "visible")};
  text-align: center;
  display: flex;
  align-items: center;
  justify-content: center;
  &:last-child {
    grid-column: 7;
  }
  margin-bottom: 16px;
  border-radius: 4px;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  -webkit-user-select: none;
  @media (hover: hover) {
    &:hover {
      opacity: 0.6;
    }
  }
  &:active {
    opacity: 0.6;
  }
  &:focus {
    outline: none;
  }
`;

const WeekRow = styled.div`
  display: contents;
`;

const WeekDay = styled.div`
  text-align: center;
  font-size: 16px;
  color: var(--fg-muted);
  font-weight: 400;
  padding: 4px 0 8px;
  text-transform: uppercase;

`;

const Grid = styled.div`
  display: contents;
`;

const Cell = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  height: 56px;
  padding: 6px 0;
  margin-top: 6px;
  cursor: ${(p) => (p.$past ? "default" : "pointer")};
  -webkit-tap-highlight-color: transparent;
  overflow: visible;
`;

const DayNum = styled.span`
  width: 38px;
  min-width: 38px;
  height: 38px;
  min-height: 38px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-bottom: 1px;
  letter-spacing: 0;
  border-radius: 50%;
  aspect-ratio: 1;
  font-size: 16px;
  font-weight: ${(p) => (p.$selected ? "600" : "400")};
  background: ${(p) => (p.$selected ? "var(--fg)" : "transparent")};
  color: ${(p) => (p.$selected ? "var(--bg)" : p.$past ? "var(--fg-muted)" : "var(--fg)")};
  @media (hover: hover) {
    ${Cell}:hover & {
      background: ${(p) => (p.$past ? "transparent" : p.$selected ? "var(--fg)" : "var(--border)")};
      opacity: ${(p) => (p.$past ? "1" : p.$selected ? "0.6" : "1")};
    }
  }
  ${Cell}:active & {
    background: ${(p) => (p.$past ? "transparent" : p.$selected ? "var(--fg)" : "var(--border)")};
    opacity: ${(p) => (p.$past ? "1" : p.$selected ? "0.6" : "1")};
  }
`;

const Dot = styled.span`
  font-size: 11px;
  color: var(--fg-muted);
  margin-top: 2px;
  font-weight: 400;
`;

const Summary = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding-top: 16px;
`;

const SummaryRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 0;
`;

const SDateRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
`;

const SDate = styled.span`
  font-size: 16px;
  font-weight: 600;
  color: var(--fg);
  flex-shrink: 0;
`;

const SCount = styled.span`
  font-size: 16px;
  color: var(--fg-muted);
  font-weight: 400;
`;

const SNames = styled.div`
  font-size: 16px;
  color: var(--fg);
`;

const Name = styled.span`
  font-size: 16px;
  color: var(--fg);
  font-weight: 400;
`;
