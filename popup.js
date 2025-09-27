// popup.js (MV3, module)
const storageKey = 'tasks_v1';

/** @typedef {{
 *  id: string;
 *  title: string;
 *  completed: boolean;
 *  createdAt: string;
 *  updatedAt: string;
 *  category?: string;
 *  dueAt?: string; // ISO string
 *  url?: string;
 * }} Task
 */

const state = {
	tasks: /** @type {Task[]} */ ([]),
	calendarTasks: /** @type {Task[]} */ ([]),
	filter: 'all',
	query: '',
	calendarAPI: null,
	isCalendarAuthenticated: false
};

const els = {
	form: /** @type {HTMLFormElement} */ (document.getElementById('taskForm')),
	title: /** @type {HTMLInputElement} */ (document.getElementById('titleInput')),
	due: /** @type {HTMLInputElement} */ (document.getElementById('dueInput')),
	category: /** @type {HTMLInputElement} */ (document.getElementById('categoryInput')),
	linkCheckbox: /** @type {HTMLInputElement} */ (document.getElementById('linkUrlCheckbox')),
	list: /** @type {HTMLUListElement} */ (document.getElementById('taskList')),
	filter: /** @type {HTMLSelectElement} */ (document.getElementById('filterSelect')),
	search: /** @type {HTMLInputElement} */ (document.getElementById('searchInput')),
	exportBtn: /** @type {HTMLButtonElement} */ (document.getElementById('exportBtn')),
	importFile: /** @type {HTMLInputElement} */ (document.getElementById('importFile')),
	tpl: /** @type {HTMLTemplateElement} */ (document.getElementById('taskItemTpl')),
	// Calendar elements
	calendarSyncBtn: /** @type {HTMLButtonElement} */ (document.getElementById('calendarSyncBtn')),
	calendarSignOutBtn: /** @type {HTMLButtonElement} */ (document.getElementById('calendarSignOutBtn')),
	calendarStatus: /** @type {HTMLDivElement} */ (document.getElementById('calendarStatus')),
	syncSettings: /** @type {HTMLDivElement} */ (document.getElementById('syncSettings')),
	autoSyncCheckbox: /** @type {HTMLInputElement} */ (document.getElementById('autoSyncCheckbox')),
	includeAllDayCheckbox: /** @type {HTMLInputElement} */ (document.getElementById('includeAllDayCheckbox')),
	// Plan My Day elements
	planMyDayBtn: /** @type {HTMLButtonElement} */ (document.getElementById('planMyDayBtn')),
	planSection: /** @type {HTMLElement} */ (document.getElementById('planSection')),
	planContent: /** @type {HTMLDivElement} */ (document.getElementById('planContent')),
	copyPlanBtn: /** @type {HTMLButtonElement} */ (document.getElementById('copyPlanBtn'))
};

function uid() {
	return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

async function load() {
	const { [storageKey]: tasks } = await chrome.storage.sync.get(storageKey);
	state.tasks = Array.isArray(tasks) ? tasks : [];
	render();
}

async function save() {
	await chrome.storage.sync.set({ [storageKey]: state.tasks });
}

function formatDue(iso) {
	if (!iso) return '';
	const d = new Date(iso);
	if (isNaN(+d)) return '';
	return d.toLocaleString();
}

function dueStatus(iso) {
	if (!iso) return 'none';
	const now = Date.now();
	const t = new Date(iso).getTime();
	if (Number.isNaN(t)) return 'none';
	if (t < now) return 'overdue';
	if (t - now <= 60 * 60 * 1000) return 'soon';
	return 'future';
}

function filterAndSearch(tasks) {
	let arr = tasks.slice();
	if (state.filter === 'active') arr = arr.filter(t => !t.completed);
	if (state.filter === 'completed') arr = arr.filter(t => t.completed);
	if (state.filter === 'calendar') arr = arr.filter(t => t.source === 'google_calendar');
	const q = state.query.trim().toLowerCase();
	if (q) {
		arr = arr.filter(t =>
			(t.title?.toLowerCase().includes(q)) ||
			(t.category?.toLowerCase().includes(q)) ||
			(t.url?.toLowerCase().includes(q))
		);
	}
	// Sort: incomplete first, then by dueAt asc, then updated desc
	arr.sort((a, b) => {
		if (a.completed !== b.completed) return a.completed ? 1 : -1;
		const ad = a.dueAt ? new Date(a.dueAt).getTime() : Infinity;
		const bd = b.dueAt ? new Date(b.dueAt).getTime() : Infinity;
		if (ad !== bd) return ad - bd;
		return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
	});
	return arr;
}

function setTitleStyles(span, completed) {
	span.classList.toggle('completed', !!completed);
}

async function getCurrentTabUrlIfChecked() {
	if (!els.linkCheckbox.checked) return undefined;
	try {
		const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
		return tab?.url;
	} catch {
		return undefined;
	}
}

function updateBadge() {
	// Background updates badge on storage changes; nothing required here.
}

// Calendar integration functions
async function initCalendarAPI() {
	if (window.CalendarAPI) {
		state.calendarAPI = new window.CalendarAPI();
		await checkCalendarAuth();
	}
}

async function checkCalendarAuth() {
	if (!state.calendarAPI) return;
	try {
		state.isCalendarAuthenticated = await state.calendarAPI.checkAuthentication();
		updateCalendarUI();
	} catch (error) {
		console.error('Calendar auth check failed:', error);
		state.isCalendarAuthenticated = false;
		updateCalendarUI();
	}
}

function updateCalendarUI() {
	if (state.isCalendarAuthenticated) {
		els.calendarSyncBtn.textContent = 'Sync Calendar';
		els.calendarSyncBtn.classList.add('authenticated');
		els.calendarSignOutBtn.style.display = 'inline-block';
		els.syncSettings.style.display = 'block';
		els.calendarStatus.textContent = 'Connected to Google Calendar';
		els.calendarStatus.className = 'status success';
	} else {
		els.calendarSyncBtn.textContent = 'Connect Google Calendar';
		els.calendarSyncBtn.classList.remove('authenticated');
		els.calendarSignOutBtn.style.display = 'none';
		els.syncSettings.style.display = 'none';
		els.calendarStatus.textContent = 'Not connected';
		els.calendarStatus.className = 'status';
	}
}

async function syncCalendar() {
	if (!state.calendarAPI) {
		await initCalendarAPI();
	}
	
	if (!state.calendarAPI) {
		els.calendarStatus.textContent = 'Calendar API not available';
		els.calendarStatus.className = 'status error';
		return;
	}

	try {
		els.calendarStatus.textContent = 'Syncing...';
		els.calendarStatus.className = 'status';
		els.calendarSyncBtn.disabled = true;

		// Run diagnostics first
		await state.calendarAPI.diagnoseSetup();

		const calendarTasks = await state.calendarAPI.syncCalendarEvents();
		state.calendarTasks = calendarTasks;
		
		// Merge calendar tasks with regular tasks (avoid duplicates)
		const existingIds = new Set(state.tasks.map(t => t.id));
		const newCalendarTasks = calendarTasks.filter(t => !existingIds.has(t.id));
		state.tasks = [...state.tasks, ...newCalendarTasks];
		
		await save();
		render();
		
		els.calendarStatus.textContent = `Synced ${calendarTasks.length} events`;
		els.calendarStatus.className = 'status success';
	} catch (error) {
		console.error('Calendar sync failed:', error);
		
		// Provide more specific error messages
		let errorMessage = 'Sync failed: ' + error.message;
		if (error.message.includes('identity')) {
			errorMessage = 'Authentication failed. Check OAuth setup.';
		} else if (error.message.includes('permission')) {
			errorMessage = 'Permission denied. Check Google Cloud Console setup.';
		} else if (error.message.includes('network') || error.message.includes('fetch')) {
			errorMessage = 'Network error. Check internet connection.';
		}
		
		els.calendarStatus.textContent = errorMessage;
		els.calendarStatus.className = 'status error';
	} finally {
		els.calendarSyncBtn.disabled = false;
	}
}

async function signOutCalendar() {
	if (!state.calendarAPI) return;
	
	try {
		await state.calendarAPI.signOut();
		state.isCalendarAuthenticated = false;
		state.calendarTasks = [];
		
		// Remove calendar tasks from main task list
		state.tasks = state.tasks.filter(t => t.source !== 'google_calendar');
		await save();
		render();
		
		updateCalendarUI();
	} catch (error) {
		console.error('Calendar sign out failed:', error);
	}
}

function applyDueBadge(timeEl, status) {
	timeEl.classList.remove('overdue', 'soon');
	if (status === 'overdue') timeEl.classList.add('overdue');
	else if (status === 'soon') timeEl.classList.add('soon');
}

// Plan My Day functionality
async function collectActiveTasks() {
	// Get all incomplete tasks
	const activeTasks = state.tasks.filter(task => !task.completed);
	
	// Format tasks for the AI prompt
	return activeTasks.map(task => ({
		title: task.title,
		category: task.category || 'No category',
		dueDate: task.dueAt ? new Date(task.dueAt).toLocaleString() : 'No due date',
		priority: determineTaskPriority(task),
		url: task.url || null
	}));
}

function determineTaskPriority(task) {
	const now = Date.now();
	const dueTime = task.dueAt ? new Date(task.dueAt).getTime() : Infinity;
	
	// Overdue tasks are highest priority
	if (dueTime < now) return 'URGENT - OVERDUE';
	
	// Tasks due within 2 hours are high priority
	if (dueTime - now <= 2 * 60 * 60 * 1000) return 'HIGH';
	
	// Tasks due today are medium priority
	const today = new Date();
	today.setHours(23, 59, 59, 999);
	if (dueTime <= today.getTime()) return 'MEDIUM';
	
	// Everything else is low priority
	return 'LOW';
}

async function callOllamaAPI(tasks) {
	const prompt = `You are my daily planning assistant.
Here are my active tasks (title, due date, category, priority):

${JSON.stringify(tasks, null, 2)}

Please create a clear, actionable plan for my day.
- Order tasks logically based on priority and due time
- Suggest realistic grouping or batching
- Highlight urgent or overdue tasks
- Keep the plan short and actionable
- Format the response in a clear, numbered list
- Include time estimates where appropriate`;

	try {
		console.log('Sending message to background script...');
		
		// Use background script to make the API call to avoid CORS issues
		const response = await chrome.runtime.sendMessage({
			action: 'callOllama',
			data: {
				model: 'llama3.2:3b',
				prompt: prompt,
				stream: false
			}
		});

		console.log('Response from background script:', response);

		if (response.error) {
			throw new Error(response.error);
		}

		return response.result || 'No response received from Ollama.';
	} catch (error) {
		console.error('Ollama API call failed:', error);
		throw error;
	}
}

// Test Ollama connection
async function testOllamaConnection() {
	try {
		console.log('Testing Ollama connection...');
		const response = await chrome.runtime.sendMessage({
			action: 'testOllama'
		});
		
		console.log('Connection test response:', response);
		
		if (response.error) {
			throw new Error(response.error);
		}
		
		return response.result;
	} catch (error) {
		console.error('Connection test failed:', error);
		throw error;
	}
}

async function generateDailyPlan() {
	try {
		// Show loading state
		els.planMyDayBtn.disabled = true;
		els.planMyDayBtn.textContent = 'Planning...';
		els.planContent.textContent = 'Testing connection to Ollama...';
		els.planSection.style.display = 'block';

		// First test the connection
		const connectionTest = await testOllamaConnection();
		console.log('Connection test result:', connectionTest);
		
		els.planContent.textContent = 'Connection successful! Generating your daily plan...';

		// Collect active tasks
		const activeTasks = await collectActiveTasks();
		
		if (activeTasks.length === 0) {
			els.planContent.textContent = 'No active tasks found. Add some tasks to get a daily plan!';
			return;
		}

		// Call Ollama API
		const plan = await callOllamaAPI(activeTasks);
		
		// Display the plan
		els.planContent.textContent = plan;
		
	} catch (error) {
		console.error('Plan generation failed:', error);
		let errorMessage = 'Failed to generate plan. ';
		
		if (error.message.includes('Unable to connect')) {
			errorMessage += 'Please make sure Ollama is running at http://localhost:11434';
		} else if (error.message.includes('llama3.2')) {
			errorMessage += 'Please make sure the llama3.2:3b model is installed in Ollama.';
		} else if (error.message.includes('403') || error.message.includes('Forbidden')) {
			errorMessage = `Chrome Extension Security Restriction Detected

The extension cannot directly access localhost due to Chrome's security policies.

SOLUTIONS:
1. Start Ollama with CORS enabled:
   ollama serve --host 0.0.0.0:11434

2. Or use a different port:
   ollama serve --host localhost:8080
   (Then update the extension to use port 8080)

3. Alternative: Use a web-based Ollama interface
   Open http://localhost:11434 in your browser

4. For development: Launch Chrome with:
   chrome --disable-web-security --user-data-dir=/tmp/chrome_dev

Current error: ${error.message}`;
		} else if (error.message.includes('fetch') || error.message.includes('network')) {
			errorMessage += 'Network error. Please check your connection and Ollama server.';
		} else {
			errorMessage += error.message;
		}
		
		els.planContent.textContent = errorMessage;
	} finally {
		// Reset button state
		els.planMyDayBtn.disabled = false;
		els.planMyDayBtn.textContent = 'Plan My Day';
	}
}

async function copyPlanToClipboard() {
	try {
		await navigator.clipboard.writeText(els.planContent.textContent);
		// Visual feedback
		const originalText = els.copyPlanBtn.textContent;
		els.copyPlanBtn.textContent = 'Copied!';
		els.copyPlanBtn.style.background = '#22c55e';
		
		setTimeout(() => {
			els.copyPlanBtn.textContent = originalText;
			els.copyPlanBtn.style.background = '#3b82f6';
		}, 2000);
	} catch (error) {
		console.error('Failed to copy plan:', error);
		// Fallback for older browsers
		const textArea = document.createElement('textarea');
		textArea.value = els.planContent.textContent;
		document.body.appendChild(textArea);
		textArea.select();
		document.execCommand('copy');
		document.body.removeChild(textArea);
		
		els.copyPlanBtn.textContent = 'Copied!';
		setTimeout(() => {
			els.copyPlanBtn.textContent = 'Copy';
		}, 2000);
	}
}

function render() {
	const list = els.list;
	list.innerHTML = '';
	const tasks = filterAndSearch(state.tasks);
	for (const t of tasks) {
		const clone = /** @type {HTMLElement} */ (els.tpl.content.cloneNode(true));
		const li = /** @type {HTMLLIElement} */ (clone.querySelector('li'));
		const toggle = /** @type {HTMLInputElement} */ (clone.querySelector('.completeToggle'));
		const titleEl = /** @type {HTMLSpanElement} */ (clone.querySelector('.title'));
		const urlEl = /** @type {HTMLAnchorElement} */ (clone.querySelector('.url'));
		const catEl = /** @type {HTMLSpanElement} */ (clone.querySelector('.category'));
		const dueEl = /** @type {HTMLTimeElement} */ (clone.querySelector('.due'));
		const editBtn = /** @type {HTMLButtonElement} */ (clone.querySelector('.editBtn'));
		const delBtn = /** @type {HTMLButtonElement} */ (clone.querySelector('.deleteBtn'));
		
		// Add calendar task styling
		if (t.source === 'google_calendar') {
			li.classList.add('calendar-task');
		}
		
		// Add priority styling
		const priority = determineTaskPriority(t);
		if (priority === 'URGENT - OVERDUE') {
			li.classList.add('overdue');
		} else if (priority === 'HIGH') {
			li.classList.add('priority-high');
		}

		toggle.checked = !!t.completed;
		titleEl.textContent = t.title;
		setTitleStyles(titleEl, t.completed);

		if (t.url) {
			urlEl.textContent = 'Open link';
			urlEl.href = t.url;
			urlEl.style.display = '';
		} else {
			urlEl.style.display = 'none';
		}

		catEl.textContent = t.category ? `#${t.category}` : '';
		dueEl.textContent = t.dueAt ? `Due: ${formatDue(t.dueAt)}` : '';
		applyDueBadge(dueEl, dueStatus(t.dueAt));
		
		// Add calendar metadata for calendar tasks
		if (t.source === 'google_calendar') {
			const metaDiv = clone.querySelector('.meta');
			const calendarMeta = document.createElement('div');
			calendarMeta.className = 'calendar-meta';
			
			if (t.location) {
				const locationSpan = document.createElement('span');
				locationSpan.className = 'location';
				locationSpan.textContent = `📍 ${t.location}`;
				calendarMeta.appendChild(locationSpan);
			}
			
			if (t.attendees > 0) {
				const attendeesSpan = document.createElement('span');
				attendeesSpan.className = 'attendees';
				attendeesSpan.textContent = `👥 ${t.attendees} attendees`;
				calendarMeta.appendChild(attendeesSpan);
			}
			
			if (t.allDay) {
				const allDaySpan = document.createElement('span');
				allDaySpan.textContent = 'All day';
				calendarMeta.appendChild(allDaySpan);
			}
			
			metaDiv.appendChild(calendarMeta);
		}

		editBtn.addEventListener('click', async () => {
			const newTitle = prompt('Edit title', t.title) ?? t.title;
			const newCategory = prompt('Edit category (optional)', t.category ?? '') || undefined;
			const newDue = prompt('Edit due (YYYY-MM-DD HH:mm) optional', t.dueAt ? new Date(t.dueAt).toISOString().slice(0,16).replace('T',' ') : '') || '';
			const newUrl = prompt('Edit URL (optional)', t.url ?? '') || undefined;
			t.title = newTitle.trim() || t.title;
			t.category = newCategory;
			t.dueAt = newDue ? new Date(newDue.replace(' ', 'T')).toISOString() : undefined;
			t.url = newUrl;
			t.updatedAt = new Date().toISOString();
			await save();
			render();
		});

		delBtn.addEventListener('click', async () => {
			if (!confirm('Delete this task?')) return;
			state.tasks = state.tasks.filter(x => x.id !== t.id);
			await save();
			render();
		});

		toggle.addEventListener('change', async () => {
			t.completed = toggle.checked;
			t.updatedAt = new Date().toISOString();
			await save();
			render();
		});

		list.appendChild(li);
	}

	updateBadge();
}

els.filter.addEventListener('change', () => {
	state.filter = els.filter.value;
	render();
});

els.search.addEventListener('input', () => {
	state.query = els.search.value;
	render();
});

els.form.addEventListener('submit', async (e) => {
	e.preventDefault();
	const title = els.title.value.trim();
	if (!title) return;
	const url = await getCurrentTabUrlIfChecked();
	const dueVal = els.due.value ? new Date(els.due.value).toISOString() : undefined;
	const task = {
		id: uid(),
		title,
		completed: false,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		category: els.category.value.trim() || undefined,
		dueAt: dueVal,
		url
	};
	state.tasks.unshift(task);
	await save();
	els.form.reset();
	render();
});

// Export tasks
els.exportBtn.addEventListener('click', () => {
	const blob = new Blob([JSON.stringify(state.tasks, null, 2)], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url; a.download = 'tasks-export.json'; a.click();
	URL.revokeObjectURL(url);
});

// Import tasks
els.importFile.addEventListener('change', async (e) => {
	const file = e.target.files?.[0];
	if (!file) return;
	const text = await file.text();
	try {
		const imported = JSON.parse(text);
		if (Array.isArray(imported)) {
			const map = new Map(state.tasks.map(t => [t.id, t]));
			for (const t of imported) {
				const id = t.id ?? uid();
				map.set(id, { ...t, id, createdAt: t.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString() });
			}
			state.tasks = Array.from(map.values());
			await save();
			render();
		} else alert('Invalid file');
	} catch { alert('Invalid JSON'); }
});

// Calendar event listeners
els.calendarSyncBtn.addEventListener('click', syncCalendar);
els.calendarSignOutBtn.addEventListener('click', signOutCalendar);

els.autoSyncCheckbox.addEventListener('change', async (e) => {
	const settings = await state.calendarAPI?.getSyncSettings() || {};
	settings.enabled = e.target.checked;
	await state.calendarAPI?.saveSyncSettings(settings);
});

els.includeAllDayCheckbox.addEventListener('change', async (e) => {
	const settings = await state.calendarAPI?.getSyncSettings() || {};
	settings.includeAllDay = e.target.checked;
	await state.calendarAPI?.saveSyncSettings(settings);
});

// Plan My Day event listeners
els.planMyDayBtn.addEventListener('click', generateDailyPlan);
els.copyPlanBtn.addEventListener('click', copyPlanToClipboard);

// Initialize
load();
initCalendarAPI();