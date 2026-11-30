const form = document.querySelector('form');
const message = document.querySelector('[role=status]');
form.addEventListener('submit', async event=>{
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const response = await fetch('/api/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    form.reset();
    form.hidden = true;
    message.textContent = 'Your CEO account is ready. Open the dashboard and choose Sign in.';
  } catch(error) {message.textContent = error.message;}
  finally {button.disabled = false;}
});
