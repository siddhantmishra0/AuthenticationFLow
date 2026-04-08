const registerForm = document.getElementById('registerForm');
const loginForm = document.getElementById('loginForm');
const dashboardBtn = document.getElementById('dashboardBtn');
const clearTokenBtn = document.getElementById('clearTokenBtn');
const consoleOutput = document.getElementById('console-output');

let typeQueue = [];
let isTyping = false;

// Append a log and handle typing effect
function addLog(text, type = 'info') {
    return new Promise(resolve => {
        typeQueue.push({ text, type, resolve });
        if (!isTyping) {
            processTypeQueue();
        }
    });
}

async function processTypeQueue() {
    if (typeQueue.length === 0) {
        isTyping = false;
        return;
    }
    
    isTyping = true;
    const { text, type, resolve } = typeQueue.shift();
    
    const div = document.createElement('div');
    div.className = `log ${type}`;
    consoleOutput.appendChild(div);
    
    // Auto-scroll
    consoleOutput.scrollTop = consoleOutput.scrollHeight;
    
    let i = 0;
    if (text.length > 0) div.classList.add('cursor');
    
    return new Promise(res => {
        const interval = setInterval(() => {
            if (i < text.length) {
                div.textContent += text.charAt(i);
                i++;
                // Keep smooth scroll while typing
                consoleOutput.scrollTop = consoleOutput.scrollHeight;
            } else {
                clearInterval(interval);
                div.classList.remove('cursor');
                resolve();
                res();
                setTimeout(() => processTypeQueue(), 200); // delay before next line
            }
        }, 15); // typing speed
    });
}

function printSteps(steps, finalState, msg) {
    let promiseChain = Promise.resolve();

    steps.forEach(step => {
        promiseChain = promiseChain.then(() => {
            let type = 'info';
            const lowerStep = step.toLowerCase();
            if (lowerStep.includes('failed') || lowerStep.includes('denied') || lowerStep.includes('error')) type = 'error';
            if (lowerStep.includes('successful') || lowerStep.includes('granted')) type = 'success';
            if (lowerStep.includes('suspicious') || lowerStep.includes('warning') || lowerStep.includes('locked')) type = 'warning';
            return addLog(`> ${step}`, type);
        });
    });

    promiseChain.then(() => {
        const finalType = finalState ? 'success' : 'error';
        addLog(`>> Result: ${msg}`, finalType);
    });
}

// Request Helper
async function makeRequest(url, method, body = null, requireAuth = false) {
    addLog(`--- Initiating ${method} ${url} ---`, 'system');
    
    const headers = { 'Content-Type': 'application/json' };
    
    if (requireAuth) {
        const token = localStorage.getItem('token');
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
    }
    
    const options = { method, headers };
    if (body) options.body = JSON.stringify(body);
    
    try {
        const response = await fetch(url, options);
        let data;
        try {
            data = await response.json();
        } catch(e) {
            data = { success: false, steps: ['Server returned non-JSON response'], message: 'Server error' };
        }
        
        // Output steps based on returned array
        printSteps(data.steps || [], data.success, data.message);
        
        return data;
    } catch (err) {
        addLog(`Fatal Error: Could not connect to API.`, 'error');
        console.error(err);
    }
}

// Event Listeners
registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;
    makeRequest('/api/auth/register', 'POST', { email, password });
});

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    
    const data = await makeRequest('/api/auth/login', 'POST', { email, password });
    
    if (data && data.success && data.token) {
        localStorage.setItem('token', data.token);
    }
});

dashboardBtn.addEventListener('click', () => {
    makeRequest('/api/auth/dashboard', 'GET', null, true);
});

clearTokenBtn.addEventListener('click', () => {
    localStorage.removeItem('token');
    addLog(`--- Token cleared from local storage ---`, 'system');
});
