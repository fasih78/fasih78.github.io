(function () {
  let history = [];
  let isOpen = false;
  let isLoading = false;

  const btn = document.createElement('button');
  btn.id = 'fchat-btn';
  btn.setAttribute('aria-label', 'Open chat with assistant');
  btn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
    </svg>
  `;

  const box = document.createElement('div');
  box.id = 'fchat-box';
  box.innerHTML = `
    <div id="fchat-header">
      <div>
        Ask about Faseh
        <span class="fchat-sub">Backend Developer · Node.js & NestJS</span>
      </div>
      <button id="fchat-close" aria-label="Close chat">&times;</button>
    </div>
    <div id="fchat-messages"></div>
    <div id="fchat-input-row">
      <input id="fchat-input" type="text" placeholder="Ask about skills, projects..." maxlength="500" autocomplete="off" />
      <button id="fchat-send">Send</button>
    </div>
  `;

  document.body.appendChild(btn);
  document.body.appendChild(box);

  const messagesEl = box.querySelector('#fchat-messages');
  const inputEl = box.querySelector('#fchat-input');
  const sendBtn = box.querySelector('#fchat-send');
  const closeBtn = box.querySelector('#fchat-close');

  function addMessage(role, content) {
    const div = document.createElement('div');
    div.className = `fchat-msg ${role === 'user' ? 'user' : 'bot'}`;
    div.textContent = content;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addTyping() {
    const div = document.createElement('div');
    div.className = 'fchat-typing';
    div.id = 'fchat-typing-indicator';
    div.textContent = 'typing...';
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function removeTyping() {
    document.getElementById('fchat-typing-indicator')?.remove();
  }

  addMessage('bot', "Hi! Ask me anything about Faseh's backend experience — OmniLink ERP, FMS, his stack, or availability for work.");

  function toggleBox(open) {
    isOpen = open;
    box.classList.toggle('open', isOpen);
    if (isOpen) inputEl.focus();
  }

  btn.addEventListener('click', () => toggleBox(!isOpen));
  closeBtn.addEventListener('click', () => toggleBox(false));

  async function sendMessage() {
    const text = inputEl.value.trim();
    if (!text || isLoading) return;

    addMessage('user', text);
    history.push({ role: 'user', content: text });
    inputEl.value = '';
    isLoading = true;
    sendBtn.disabled = true;
    addTyping();

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history }),
      });
      const data = await res.json();
      removeTyping();

      if (data.ok) {
        addMessage('bot', data.reply);
        history.push({ role: 'assistant', content: data.reply });
      } else {
        addMessage('bot', data.error || 'Something went wrong. Please try again.');
      }
    } catch {
      removeTyping();
      alert('Connection error — please try again, or reach out via the contact form below.');
      addMessage('bot', 'Connection error — please try again, or reach out via the contact form below.');
    } finally {
      isLoading = false;
      sendBtn.disabled = false;
    }
  }

  sendBtn.addEventListener('click', sendMessage);
  inputEl.addEventListener('keydown', e => {
    if (e.key === 'Enter') sendMessage();
  });
})();