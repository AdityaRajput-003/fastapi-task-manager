import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import "./App.css";

function App() {

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tasks, setTasks] = useState([]);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(() =>
    Boolean(localStorage.getItem("access_token"))
  );
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [tasksError, setTasksError] = useState("");
  const fetchTasksPromiseRef = useRef(null);
  const [filter, setFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [togglingTaskIds, setTogglingTaskIds] = useState([]);
  const [toggleError, setToggleError] = useState("");
  const togglingTaskIdsRef = useRef(new Set());
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editTaskId, setEditTaskId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const clearSession = useCallback(() => {
    localStorage.removeItem("access_token");
    fetchTasksPromiseRef.current = null;
    togglingTaskIdsRef.current.clear();

    setIsLoggedIn(false);
    setTasks([]);
    setTasksError("");
    setIsLoadingTasks(false);
    setFilter("all");
    setSearchQuery("");
    setTogglingTaskIds([]);
    setToggleError("");
  }, []);

  const fetchTasks = useCallback(async ({ force = false } = {}) => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      return;
    }

    while (fetchTasksPromiseRef.current) {
      if (!force) {
        return fetchTasksPromiseRef.current;
      }
      await fetchTasksPromiseRef.current;
      if (localStorage.getItem("access_token") !== token) {
        return;
      }
    }

    setTasksError("");
    setIsLoadingTasks(true);

    const requestPromise = (async () => {
      try {
        const response = await axios.get(
          "http://127.0.0.1:8000/tasks",
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        if (localStorage.getItem("access_token") !== token) {
          return;
        }

        setTasks(response.data);
      } catch (error) {
        if (localStorage.getItem("access_token") !== token) {
          return;
        }

        const status = error.response?.status;

        if (!error.response) {
          setTasksError("Unable to load tasks. Please check your connection and try again.");
        } else if (status === 401) {
          if (localStorage.getItem("access_token") === token) {
            clearSession();
          }
        } else if (status === 403) {
          setTasksError("You do not have permission to view these tasks.");
        } else {
          setTasksError("Something went wrong while loading your tasks. Please try again.");
        }
      } finally {
        if (fetchTasksPromiseRef.current === requestPromise) {
          fetchTasksPromiseRef.current = null;
        }
        if (localStorage.getItem("access_token") === token) {
          setIsLoadingTasks(false);
        }
      }
    })();

    fetchTasksPromiseRef.current = requestPromise;
    return requestPromise;
  }, [clearSession]);

  useEffect(() => {
    let isMounted = true;

    async function verifyAuth() {
      const token = localStorage.getItem("access_token");

      if (!token) {
        return;
      }

      try {
        await axios.get("http://127.0.0.1:8000/auth/me", {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        if (!isMounted) {
          return;
        }

        setIsLoggedIn(true);
        fetchTasks();
      } catch (error) {
        const status = error.response?.status;

        if (status === 401 || status === 403) {
          localStorage.removeItem("access_token");
          if (isMounted) {
            setIsLoggedIn(false);
          }
        } else {
          // Preserve token on network or 5xx errors so temporary backend issues don't log the user out.
          console.error("Failed to verify authentication:", error);
        }
      } finally {
        if (isMounted) {
          setIsCheckingAuth(false);
        }
      }
    }

    verifyAuth();

    return () => {
      isMounted = false;
    };
  }, [fetchTasks]);

  async function handleLogin() {
    if (isLoggingIn) {
      return;
    }

    setLoginError("");
    setIsLoggingIn(true);

    try {
      const response = await axios.post(
        "http://127.0.0.1:8000/auth/login",
        {
          email: email,
          password: password
        }
      );

      const token = response.data.access_token;

      localStorage.setItem("access_token", token);
      setIsLoggedIn(true);
      console.log("Login successful!");

      await fetchTasks();
    } catch (error) {
      if (!error.response) {
        setLoginError("Unable to connect to the server. Please try again.");
      } else if (error.response.status === 401) {
        setLoginError("Invalid email or password.");
      } else if (error.response.status === 422) {
        setLoginError("Please enter a valid email address and password.");
      } else {
        setLoginError("Server error occurred. Please try again later.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  }

  function handleLogout() {
    clearSession();
  }

  async function handleToggleComplete(task) {
    if (togglingTaskIdsRef.current.has(task.id)) {
      return;
    }

    const token = localStorage.getItem("access_token");
    if (!token) {
      return;
    }

    togglingTaskIdsRef.current.add(task.id);
    setTogglingTaskIds((prev) =>
      prev.includes(task.id) ? prev : [...prev, task.id]
    );
    setToggleError("");

    try {
      const response = await axios.patch(
        `http://127.0.0.1:8000/tasks/${task.id}`,
        {
          completed: !task.completed
        },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      if (localStorage.getItem("access_token") !== token) {
        return;
      }

      setTasks((prev) =>
        prev.map((item) => (item.id === task.id ? response.data : item))
      );
    } catch (error) {
      if (localStorage.getItem("access_token") !== token) {
        return;
      }

      const status = error.response?.status;

      if (status === 401) {
        if (localStorage.getItem("access_token") === token) {
          clearSession();
        }
      } else if (status === 403) {
        setToggleError("You do not have permission to update this task.");
      } else if (!error.response) {
        setToggleError("Unable to update task. Please check your connection and try again.");
      } else {
        setToggleError("Failed to update task status. Please try again.");
      }
    } finally {
      if (localStorage.getItem("access_token") === token) {
        togglingTaskIdsRef.current.delete(task.id);
        setTogglingTaskIds((prev) => prev.filter((id) => id !== task.id));
      }
    }
  }

  async function handleCreateTask() {
    const token = localStorage.getItem("access_token");

    await axios.post(
      "http://127.0.0.1:8000/tasks",
      {
        title: title,
        description: description,
        completed: false
      },
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    await fetchTasks({ force: true });

    setTitle("");
    setDescription("");
  }

  async function handleDeleteTask(taskId) {
    const token = localStorage.getItem("access_token");

    await axios.delete(
      `http://127.0.0.1:8000/tasks/${taskId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    await fetchTasks({ force: true });
  }

  function handleEditClick(task) {
    setEditTaskId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description);
  }

  async function handleUpdateTask() {
    const token = localStorage.getItem("access_token");

    await axios.patch(
      `http://127.0.0.1:8000/tasks/${editTaskId}`,
      {
        title: editTitle,
        description: editDescription
      },
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    await fetchTasks({ force: true });

    setEditTaskId(null);
    setEditTitle("");
    setEditDescription("");
  }

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();

  const searchMatchedTasks = normalizedSearchQuery
    ? tasks.filter((task) => {
        const taskTitle = (task.title ?? "").toLowerCase();
        const taskDescription = (task.description ?? "").toLowerCase();
        return (
          taskTitle.includes(normalizedSearchQuery) ||
          taskDescription.includes(normalizedSearchQuery)
        );
      })
    : tasks;

  const filteredTasks = searchMatchedTasks.filter((task) => {
    if (filter === "pending") {
      return !task.completed;
    }
    if (filter === "completed") {
      return task.completed;
    }
    return true;
  });

  const pendingCount = searchMatchedTasks.filter((task) => !task.completed).length;
  const completedCount = searchMatchedTasks.filter((task) => task.completed).length;

  const trimmedSearchQuery = searchQuery.trim();
  const emptyFilterMessage = normalizedSearchQuery
    ? filter === "pending"
      ? `No pending tasks match "${trimmedSearchQuery}".`
      : filter === "completed"
        ? `No completed tasks match "${trimmedSearchQuery}".`
        : `No tasks match "${trimmedSearchQuery}".`
    : filter === "pending"
      ? "No pending tasks."
      : filter === "completed"
        ? "No completed tasks."
        : "No tasks yet. Create your first task above to get started.";

  return (
    <div className="app-container">
      {isCheckingAuth ? (
        <div className="login-container">
          <div className="login-card">
            <h1>TaskFlow</h1>
            <p>Checking session...</p>
          </div>
        </div>
      ) : isLoggedIn ? (
        <div className="dashboard">

          <header className="navbar">
            <h2 className="logo">TaskFlow</h2>
            <button className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          </header>

          <main className="main-content">

            <div className="welcome-section">
              <h1>My Dashboard</h1>
              <p>Organize your work and stay productive.</p>
            </div>

            <div className="create-task-card">
              <h2>Create a New Task</h2>

              <input
                type="text"
                placeholder="Task title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              <textarea
                placeholder="Task description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              <button className="primary-btn" onClick={handleCreateTask}>
                + Add Task
              </button>
            </div>

            <section className="tasks-section">
              <div className="tasks-header">
                <h2>Your Tasks</h2>

                {!isLoadingTasks && !tasksError && tasks.length > 0 && (
                  <div className="filter-bar" role="group" aria-label="Filter tasks">
                    <button
                      className={`filter-btn ${filter === "all" ? "active" : ""}`}
                      onClick={() => setFilter("all")}
                    >
                      All ({searchMatchedTasks.length})
                    </button>
                    <button
                      className={`filter-btn ${filter === "pending" ? "active" : ""}`}
                      onClick={() => setFilter("pending")}
                    >
                      Pending ({pendingCount})
                    </button>
                    <button
                      className={`filter-btn ${filter === "completed" ? "active" : ""}`}
                      onClick={() => setFilter("completed")}
                    >
                      Completed ({completedCount})
                    </button>
                  </div>
                )}
              </div>

              {!isLoadingTasks && !tasksError && tasks.length > 0 && (
                <div className="search-bar">
                  <input
                    type="text"
                    className="search-input"
                    placeholder="Search tasks by title or description..."
                    aria-label="Search tasks"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && searchQuery) {
                        setSearchQuery("");
                      }
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="clear-search-btn"
                      onClick={() => setSearchQuery("")}
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              {toggleError && (
                <div className="tasks-error-card toggle-error-banner" role="alert">
                  <p>{toggleError}</p>
                  <button
                    className="dismiss-btn"
                    onClick={() => setToggleError("")}
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {isLoadingTasks ? (
                <div className="tasks-status-card">
                  <p>Loading your tasks...</p>
                </div>
              ) : tasksError ? (
                <div className="tasks-error-card" role="alert">
                  <p>{tasksError}</p>
                  <button
                    className="retry-btn"
                    onClick={() => fetchTasks()}
                    disabled={isLoadingTasks}
                  >
                    Retry
                  </button>
                </div>
              ) : tasks.length === 0 ? (
                <div className="tasks-status-card">
                  <p>No tasks yet. Create your first task above to get started.</p>
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="tasks-status-card empty-filtered-card">
                  <p>{emptyFilterMessage}</p>
                  {normalizedSearchQuery && (
                    <button
                      type="button"
                      className="clear-search-btn"
                      onClick={() => setSearchQuery("")}
                    >
                      Clear Search
                    </button>
                  )}
                </div>
              ) : (
                <div className="tasks-grid">
                  {filteredTasks.map((task) => {
                    const isToggling = togglingTaskIds.includes(task.id);
                    return (
                      <div
                        className={`task-card ${task.completed ? "task-completed" : ""}`}
                        key={task.id}
                      >

                        <h3>{task.title}</h3>

                        <p className="task-description">
                          {task.description}
                        </p>

                        <p className={`task-status ${task.completed ? "completed" : ""}`}>
                          {task.completed ? "Completed" : "Pending"}
                        </p>

                        <div className="task-actions">
                          <button
                            className="toggle-btn"
                            onClick={() => handleToggleComplete(task)}
                            disabled={isToggling}
                          >
                            {isToggling
                              ? "Updating..."
                              : task.completed
                                ? "Mark Pending"
                                : "Mark Completed"}
                          </button>

                          <button
                            className="edit-btn"
                            onClick={() => handleEditClick(task)}
                          >
                            Edit
                          </button>

                          <button
                            className="delete-btn"
                            onClick={() => handleDeleteTask(task.id)}
                          >
                            Delete
                          </button>
                        </div>

                        {editTaskId === task.id && (
                          <div className="edit-form">

                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                            />

                            <textarea
                              value={editDescription}
                              onChange={(e) => setEditDescription(e.target.value)}
                            />

                            <button
                              className="primary-btn"
                              onClick={handleUpdateTask}
                            >
                              Save Changes
                            </button>

                          </div>
                        )}

                      </div>
                    );
                  })}
                </div>
              )}
            </section>

          </main>
        </div>
      ) : (
        <div className="login-container">
          <div className="login-card">

            <h1>TaskFlow</h1>
            <p>Welcome back! Login to manage your tasks.</p>

            <input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {loginError && (
              <p className="login-error" role="alert">
                {loginError}
              </p>
            )}

            <button
              className="primary-btn"
              onClick={handleLogin}
              disabled={isLoggingIn}
            >
              {isLoggingIn ? "Logging in..." : "Login"}
            </button>

          </div>
        </div>
      )}
    </div>
  );
}

export default App;