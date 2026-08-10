// --- APPLICATION STATE (in-memory only; no browser storage) ---
let isLoginMode = true;
let currentUser = null;
let tasks = [];

const users = [];          // { username, password }
const tasksByUser = {};    // username -> task array

// DOM Elements
const authContainer = document.getElementById('auth-container');
const appContainer = document.getElementById('app-container');
const authForm = document.getElementById('auth-form');
const authTitle = document.getElementById('auth-title');
const authSubtitle = document.getElementById('auth-subtitle');
const authBtn = document.getElementById('auth-btn');
const authSwitchLink = document.getElementById('auth-switch-link');
const switchText = document.getElementById('switch-text');
const authUsername = document.getElementById('auth-username');
const authPassword = document.getElementById('auth-password');
const logoutBtn = document.getElementById('logout-btn');
const displayUsername = document.getElementById('display-username');

const taskForm = document.getElementById('task-form');
const taskIdInput = document.getElementById('task-id');
const taskTitleInput = document.getElementById('task-title');
const taskCategoryInput = document.getElementById('task-category');
const taskPriorityInput = document.getElementById('task-priority');
const taskDeadlineInput = document.getElementById('task-deadline');
const taskRecurringInput = document.getElementById('task-recurring');
const taskListEl = document.getElementById('task-list');
const searchInput = document.getElementById('search-input');
const filterStatus = document.getElementById('filter-status');
const filterCategory = document.getElementById('filter-category');
const progressBar = document.getElementById('progress-bar');
const progressPercentage = document.getElementById('progress-percentage');
const formHeading = document.getElementById('form-heading');
const saveTaskBtn = document.getElementById('save-task-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

// --- AUTH LOGIC ---
authSwitchLink.addEventListener('click', (e) => {
    e.preventDefault();
    isLoginMode = !isLoginMode;
    if (isLoginMode) {
        authTitle.textContent = "Welcome Back";
        authSubtitle.textContent = "Log in to manage your tasks";
        authBtn.textContent = "Log In";
        switchText.textContent = "Don't have an account?";
        authSwitchLink.textContent = "Register";
    } else {
        authTitle.textContent = "Create Account";
        authSubtitle.textContent = "Sign up to start organizing tasks";
        authBtn.textContent = "Register";
        switchText.textContent = "Already have an account?";
        authSwitchLink.textContent = "Log In";
    }
});

authForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = authUsername.value.trim();
    const password = authPassword.value.trim();

    if (isLoginMode) {
        const user = users.find(u => u.username === username && u.password === password);
        if (user) {
            loginUser(username);
        } else {
            alert('Invalid username or password!');
        }
    } else {
        if (users.some(u => u.username === username)) {
            alert('Username already exists!');
            return;
        }
        users.push({ username, password });
        alert('Registration successful! Please log in.');
        isLoginMode = true;
        authSwitchLink.click();
        authForm.reset();
    }
});

function loginUser(username) {
    currentUser = username;
    displayUsername.textContent = username;
    authContainer.classList.add('hidden');
    appContainer.classList.remove('hidden');
    loadUserData();
    requestNotificationPermission();
}

logoutBtn.addEventListener('click', () => {
    currentUser = null;
    tasks = [];
    appContainer.classList.add('hidden');
    authContainer.classList.remove('hidden');
    authForm.reset();
});

// --- TASK MANAGEMENT LOGIC ---
function loadUserData() {
    tasks = tasksByUser[currentUser] || [];
    renderTasks();
}

function saveUserData() {
    tasksByUser[currentUser] = tasks;
    renderTasks();
}

taskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = taskIdInput.value;
    const title = taskTitleInput.value.trim();
    const category = taskCategoryInput.value;
    const priority = taskPriorityInput.value;
    const deadline = taskDeadlineInput.value;
    const recurring = taskRecurringInput.value;

    if (id) {
        // Update
        tasks = tasks.map(t => t.id == id ? { ...t, title, category, priority, deadline, recurring } : t);
        resetTaskForm();
    } else {
        // Create
        const newTask = {
            id: Date.now(),
            title,
            category,
            priority,
            deadline,
            recurring,
            completed: false
        };
        tasks.push(newTask);
        taskForm.reset();
        taskPriorityInput.value = 'Medium';
    }
    saveUserData();
});

function renderTasks() {
    const search = searchInput.value.toLowerCase();
    const statusFilter = filterStatus.value;
    const categoryFilter = filterCategory.value;

    let filtered = tasks.filter(t => {
        const matchesSearch = t.title.toLowerCase().includes(search);
        const matchesStatus = statusFilter === 'all' ? true : statusFilter === 'completed' ? t.completed : !t.completed;
        const matchesCategory = categoryFilter === 'all' ? true : t.category === categoryFilter;
        return matchesSearch && matchesStatus && matchesCategory;
    });

    taskListEl.innerHTML = '';

    if (filtered.length === 0) {
        taskListEl.innerHTML = `<div class="empty-state"><i class="fa-solid fa-clipboard-list fa-3x"></i><p>No tasks found.</p></div>`;
        updateProgress();
        return;
    }

    filtered.forEach(task => {
        const card = document.createElement('div');
        const priorityClass = `priority-${task.priority.toLowerCase()}`;
        card.className = `task-card ${priorityClass}-border ${task.completed ? 'completed' : ''}`;

        const formattedDate = task.deadline ? new Date(task.deadline).toLocaleString() : 'No Deadline';

        card.innerHTML = `
            <div class="task-info">
                <input type="checkbox" ${task.completed ? 'checked' : ''} onclick="toggleTask(${task.id})" aria-label="Mark task complete">
                <div class="task-details">
                    <h4 class="task-title">${escapeHtml(task.title)}</h4>
                    <div class="task-meta">
                        <span class="badge ${priorityClass}">${task.priority}</span>
                        <span><i class="fa-solid fa-folder"></i> ${task.category}</span>
                        <span><i class="fa-solid fa-calendar"></i> ${formattedDate}</span>
                        ${task.recurring !== 'None' ? `<span><i class="fa-solid fa-rotate"></i> ${task.recurring}</span>` : ''}
                    </div>
                </div>
            </div>
            <div class="task-actions">
                <button class="edit" onclick="editTask(${task.id})" aria-label="Edit task"><i class="fa-solid fa-pen-to-square"></i></button>
                <button class="delete" onclick="deleteTask(${task.id})" aria-label="Delete task"><i class="fa-solid fa-trash"></i></button>
            </div>
        `;
        taskListEl.appendChild(card);
    });

    updateProgress();
}

function toggleTask(id) {
    tasks = tasks.map(t => {
        if (t.id === id) {
            const updatedStatus = !t.completed;
            if (updatedStatus && t.recurring !== 'None') {
                createNewRecurringTask(t);
            }
            return { ...t, completed: updatedStatus };
        }
        return t;
    });
    saveUserData();
}

function createNewRecurringTask(task) {
    let nextDeadline = task.deadline ? new Date(task.deadline) : null;
    if (nextDeadline) {
        if (task.recurring === 'Daily') nextDeadline.setDate(nextDeadline.getDate() + 1);
        if (task.recurring === 'Weekly') nextDeadline.setDate(nextDeadline.getDate() + 7);
    }

    const recurringTask = {
        ...task,
        id: Date.now() + 1,
        completed: false,
        deadline: nextDeadline ? nextDeadline.toISOString().slice(0, 16) : ''
    };
    tasks.push(recurringTask);
}

function editTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    taskIdInput.value = task.id;
    taskTitleInput.value = task.title;
    taskCategoryInput.value = task.category;
    taskPriorityInput.value = task.priority;
    taskDeadlineInput.value = task.deadline;
    taskRecurringInput.value = task.recurring;

    formHeading.innerHTML = `<i class="fa-solid fa-pen-to-square"></i> Edit Task`;
    saveTaskBtn.textContent = "Update Task";
    cancelEditBtn.classList.remove('hidden');
}

cancelEditBtn.addEventListener('click', resetTaskForm);

function resetTaskForm() {
    taskForm.reset();
    taskPriorityInput.value = 'Medium';
    taskIdInput.value = '';
    formHeading.innerHTML = `<i class="fa-solid fa-circle-plus"></i> Add New Task`;
    saveTaskBtn.textContent = "Add Task";
    cancelEditBtn.classList.add('hidden');
}

function deleteTask(id) {
    if (confirm('Are you sure you want to delete this task?')) {
        tasks = tasks.filter(t => t.id !== id);
        saveUserData();
    }
}

function updateProgress() {
    if (tasks.length === 0) {
        progressBar.style.width = '0%';
        progressPercentage.textContent = '0%';
        return;
    }
    const completedCount = tasks.filter(t => t.completed).length;
    const percentage = Math.round((completedCount / tasks.length) * 100);
    progressBar.style.width = `${percentage}%`;
    progressPercentage.textContent = `${percentage}%`;
}

// Filters and Search event listeners
searchInput.addEventListener('input', renderTasks);
filterStatus.addEventListener('change', renderTasks);
filterCategory.addEventListener('change', renderTasks);

// --- NOTIFICATIONS & REMINDERS ---
function requestNotificationPermission() {
    if ("Notification" in window && Notification.permission !== "granted") {
        Notification.requestPermission();
    }
}

// Check reminders every minute
setInterval(() => {
    if (!currentUser) return;
    const now = new Date().toISOString().slice(0, 16);
    tasks.forEach(task => {
        if (!task.completed && task.deadline === now) {
            if ("Notification" in window && Notification.permission === "granted") {
                new Notification("Task Reminder!", { body: `Due now: ${task.title}` });
            }
        }
    });
}, 60000);

function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
