import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { Brand, Icon, Spinner, ErrorBox } from "./components/UI";
import Layout from "./components/Layout";
import Auth from "./pages/Auth";
import Learn from "./pages/Learn";
import Practice from "./pages/Practice";
import Profile from "./pages/Profile";
import Session from "./pages/Session";
import Courses from "./pages/Courses";
import Roadmap from "./pages/Roadmap";
import Padepokan from "./pages/Padepokan";
import Payment from "./pages/Payment";
import Vouchers from "./pages/Vouchers";
import Quiz from "./pages/Quiz";
import ClassRoom from "./pages/ClassRoom";
import Bank from "./pages/Bank";
import ProfileEdit from "./pages/ProfileEdit";
import AvatarPickerPage from "./pages/AvatarPickerPage";
import QuizSession from "./pages/QuizSession";
import ChatWidget from "./pages/ChatWidget";
import Teacher from "./pages/Teacher";
import Admin from "./pages/Admin";
import "./courses.css";
const getRoute = () => window.location.hash.replace(/^#\/?/, "") || "learn";
export default function App() {
  const [route, setRoute] = useState(getRoute),
    [user, setUser] = useState(null),
    [data, setData] = useState(null),
    [boot, setBoot] = useState(true),
    [error, setError] = useState(null),
    [startError, setStartError] = useState(null),
    [starting, setStarting] = useState(false);
  const identity = useRef(null),
    startLock = useRef(false),
    readGeneration = useRef(0);
  identity.current = user?.id;
  const navigate = useCallback((r) => {
    window.location.hash = `/${r}`;
  }, []);
  const refresh = useCallback(async () => {
    const expected = identity.current,
      g = ++readGeneration.current;
    setError(null);
    const d = await api("/dashboard");
    if (expected === identity.current && g === readGeneration.current) {
      setData(d);
      setUser(d.user);
    }
    return d;
  }, []);
  useEffect(() => {
    const changed = () => {
      setRoute(getRoute());
      setStartError(null);
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    const loggedOut = () => {
      readGeneration.current++;
      setUser(null);
      setData(null);
      setError(null);
      navigate("learn");
    };
    window.addEventListener("hashchange", changed);
    window.addEventListener("luma:logout", loggedOut);
    return () => {
      window.removeEventListener("hashchange", changed);
      window.removeEventListener("luma:logout", loggedOut);
    };
  }, [navigate]);
  useEffect(() => {
    let active = true;
    api("/me")
      .then((r) => {
        if (active) setUser(r.user);
      })
      .catch((e) => {
        if (active && e.status !== 401) setError(e);
      })
      .finally(() => {
        if (active) setBoot(false);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!user || route.startsWith("session/")) return;
    let active = true;
    const g = ++readGeneration.current;
    setError(null);
    api("/dashboard")
      .then((d) => {
        if (active && g === readGeneration.current) {
          setData(d);
          setUser(d.user);
        }
      })
      .catch((e) => {
        if (active && g === readGeneration.current) setError(e);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.activeCourseId, route]);
  useEffect(() => {
    if (
      user &&
      (user.role ?? "murid") === "murid" &&
      !user.activeCourseId &&
      ["learn", "practice"].includes(route)
    )
      navigate("courses");
  }, [user?.id, user?.activeCourseId, user?.role, route, navigate]);
  async function selectCourse(id) {
    if (startLock.current) return;
    startLock.current = true;
    setStarting(true);
    setStartError(null);
    readGeneration.current++;
    try {
      const r = await api(`/courses/${id}/select`, {
        method: "POST",
        body: {},
      });
      setUser(r.user);
      setData(null);
      navigate("learn");
    } catch (e) {
      setStartError(e);
    } finally {
      setStarting(false);
      startLock.current = false;
    }
  }
  async function start(id, mode = "learn") {
    if (startLock.current) return;
    startLock.current = true;
    setStarting(true);
    setStartError(null);
    try {
      const s = await api(`/lessons/${id}/start`, {
        method: "POST",
        body: { mode },
      });
      navigate(`session/${s.id}`);
    } catch (e) {
      setStartError(e);
    } finally {
      setStarting(false);
      startLock.current = false;
    }
  }
  const syncIdentity = useCallback((updated) => {
    if (!updated) return;
    setUser((u) => (u ? { ...u, ...updated } : u));
    setData((d) => (d ? { ...d, user: { ...d.user, ...updated } } : d));
  }, []);
  const logout = async () => {
    await api("/auth/logout", { method: "POST", body: {} });
    readGeneration.current++;
    setUser(null);
    setData(null);
    setError(null);
    navigate("learn");
  };
  if (boot)
    return (
      <div className="app-loading">
        <Brand />
        <Spinner label="Membuka perjalananmu…" />
      </div>
    );
  if (error)
    return (
      <div className="app-loading">
        <Brand />
        <ErrorBox
          error={error}
          retry={async () => {
            setError(null);
            try {
              const r = await api("/me");
              setUser(r.user);
              await refresh();
            } catch (e) {
              if (e.status === 401) {
                setUser(null);
                setData(null);
              } else setError(e);
            }
          }}
        />
      </div>
    );
  if (!user)
    return (
      <Auth
        onAuthenticated={(u) => {
          setData(null);
          setUser(u);
          navigate(
            u.role === "guru"
              ? "teacher"
              : u.role === "admin"
                ? "admin"
                : u.activeCourseId
                  ? "learn"
                  : "courses",
          );
        }}
      />
    );
  if (route === "avatar")
    return (
      <AvatarPickerPage
        user={user}
        onUpdated={syncIdentity}
        onDone={() =>
          navigate(
            user.role === "guru"
              ? "teacher"
              : user.role === "admin"
                ? "admin"
                : "learn",
          )
        }
      />
    );
  if (route.startsWith("class/"))
    return (
      <ClassRoom
        key={route}
        sessionId={route.slice(6)}
        onExit={() => {
          setData(null);
          navigate(
            user.role === "guru"
              ? "teacher"
              : user.role === "admin"
                ? "admin"
                : "roadmap",
          );
        }}
      />
    );
  if (
    (user.role === "guru" || user.role === "admin") &&
    route === "profile-edit"
  )
    return (
      <div className="tea-shell">
        <header className="tea-top">
          <div className="tea-brand">
            <Brand />
            <span className="tea-role">
              {user.role === "admin" ? "ADMIN" : "GURU"}
            </span>
          </div>
          <div className="tea-actions">
            <a
              className="btn secondary small"
              href={user.role === "admin" ? "#/admin" : "#/teacher"}
            >
              ‹ Kembali
            </a>
            <button className="btn logout small" onClick={logout}>
              <Icon name="exit" size={16} /> Keluar
            </button>
          </div>
        </header>
        <main className="tea-main">
          <ProfileEdit standalone onUpdated={syncIdentity} />
        </main>
      </div>
    );
  if (user.role === "guru") return <Teacher user={user} onLogout={logout} />;
  if (user.role === "admin") return <Admin user={user} onLogout={logout} />;
  if (route.startsWith("quiz/"))
    return (
      <Quiz
        key={route}
        quizId={route.slice(5)}
        onExit={() => {
          setData(null);
          navigate("roadmap");
        }}
        onFinished={() => setData(null)}
      />
    );
  if (route === "quiz-session" || route.startsWith("quiz-session/")) {
    const parts = route.split("/");
    let initialSubject = null;
    let initialDay = null;
    let initialSessionId = null;
    if (parts[1] === "session" && parts[2]) initialSessionId = parts[2];
    else if (parts[1] === "personalized") initialSubject = "personalized";
    else if (parts[1]) initialSubject = parts[1];
    const dayCandidate =
      initialSubject === "personalized" ? parts[2] : parts[2];
    if (initialSubject && dayCandidate) {
      const parsedDay = Number(dayCandidate);
      if (Number.isInteger(parsedDay)) initialDay = parsedDay;
    }
    return (
      <QuizSession
        key={route}
        user={user}
        initialSubject={initialSubject}
        initialDay={initialDay}
        initialSessionId={initialSessionId}
        autoStart={Boolean(initialSubject)}
        onExit={() => {
          setData(null);
          navigate("padepokan");
        }}
      />
    );
  }
  if (route.startsWith("session/"))
    return (
      <Session
        key={route}
        startError={startError}
        starting={starting}
        id={route.slice(8)}
        onExit={() => {
          setData(null);
          navigate("learn");
        }}
        onPractice={(id) => start(id, "practice")}
      />
    );
  if (!data)
    return (
      <div className="app-loading">
        <Brand />
        <Spinner label="Menyiapkan jalur belajarmu…" />
      </div>
    );
  const page = [
    "courses",
    "learn",
    "practice",
    "profile",
    "roadmap",
    "vouchers",
    "bank",
    "profile-edit",
    "padepokan",
    "payment",
  ].includes(route)
    ? route
    : "learn";
  return (
    <Layout page={page} data={data} navigate={navigate}>
      {startError && (
        <div className="inline-error" role="alert">
          {startError.message}
          <button onClick={() => setStartError(null)}>Tutup</button>
        </div>
      )}
      {page === "courses" ? (
        <Courses onSelect={selectCourse} busy={starting} />
      ) : page === "learn" ? (
        <Learn data={data} onStart={start} busy={starting} />
      ) : page === "practice" ? (
        <Practice data={data} onStart={start} busy={starting} />
      ) : page === "roadmap" ? (
        <Roadmap navigate={navigate} />
      ) : page === "padepokan" ? (
        <Padepokan />
      ) : page === "vouchers" ? (
        <Vouchers />
      ) : page === "payment" ? (
        <Payment />
      ) : page === "bank" ? (
        <Bank />
      ) : page === "profile-edit" ? (
        <ProfileEdit onUpdated={syncIdentity} />
      ) : (
        <Profile data={data} onRefresh={refresh} onLogout={logout} />
      )}
      <ChatWidget />
    </Layout>
  );
}
