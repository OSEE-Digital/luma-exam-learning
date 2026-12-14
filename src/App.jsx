import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { Brand, Spinner, ErrorBox } from "./components/UI";
import Layout from "./components/Layout";
import Auth from "./pages/Auth";
import Learn from "./pages/Learn";
import Practice from "./pages/Practice";
import Profile from "./pages/Profile";
import Quiz from "./pages/Quiz";
import Session from "./pages/Session";
import Courses from "./pages/Courses";
import "./courses.css";
import "./enhancements.css";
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
      !user.activeCourseId &&
      !route.startsWith("session/") &&
      !["courses", "profile", "quiz"].includes(route)
    )
      navigate("courses");
  }, [user?.id, user?.activeCourseId, route, navigate]);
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
  async function logout() {
    await api("/auth/logout", { method: "POST", body: {} });
    readGeneration.current++;
    setUser(null);
    setData(null);
    setError(null);
    navigate("learn");
  }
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
          navigate(u.activeCourseId ? "learn" : "courses");
        }}
      />
    );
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
  const page = ["courses", "learn", "practice", "quiz", "profile"].includes(
    route,
  )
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
      ) : page === "quiz" ? (
        <Quiz user={data.user} onRefresh={refresh} onNavigate={navigate} />
      ) : (
        <Profile data={data} onRefresh={refresh} onLogout={logout} />
      )}
    </Layout>
  );
}
