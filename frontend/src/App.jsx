import { useEffect, useRef, useState } from "react";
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
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editTaskId, setEditTaskId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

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
  }, []);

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

  async function fetchTasks({ force = false } = {}) {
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
          localStorage.removeItem("access_token");
          setIsLoggedIn(false);
          setTasks([]);
          setTasksError("");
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
  }

  function handleLogout() {
    localStorage.removeItem("access_token");
    fetchTasksPromiseRef.current = null;

    setIsLoggedIn(false);
    setTasks([]);
    setTasksError("");
    setIsLoadingTasks(false);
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
              <h2>Your Tasks</h2>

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
              ) : (
                <div className="tasks-grid">
                  {tasks.map((task) => (
                    <div className="task-card" key={task.id}>

                      <h3>{task.title}</h3>

                      <p className="task-description">
                        {task.description}
                      </p>

                      <p className="task-status">
                        {task.completed ? "Completed" : "Pending"}
                      </p>

                      <div className="task-actions">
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
                  ))}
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