// Simple Personal Finance Dashboard
(function(){
  const form = document.getElementById('transaction-form');
  const titleIn = document.getElementById('title');
  const amountIn = document.getElementById('amount');
  const typeIn = document.getElementById('type');
  const dateIn = document.getElementById('date');
  const listEl = document.getElementById('transaction-list');
  const totalIncomeEl = document.getElementById('total-income');
  const totalExpenseEl = document.getElementById('total-expense');
  const balanceEl = document.getElementById('balance');
  const emptyMsg = document.getElementById('empty-msg');
  const exportBtn = document.getElementById('export-btn');
  const clearBtn = document.getElementById('clear-btn');
  const chartCanvas = document.getElementById('chart');
  const ctx = chartCanvas.getContext('2d');

  const STORAGE_KEY = 'pf_transactions_v1';

  let transactions = load();

  // default date to today in the input
  dateIn.value = new Date().toISOString().slice(0,10);

  form.addEventListener('submit', e => {
    e.preventDefault();
    addTransaction();
  });

  exportBtn.addEventListener('click', exportCSV);
  clearBtn.addEventListener('click', clearAll);

  function addTransaction(){
    const title = titleIn.value.trim();
    const rawAmount = amountIn.value;
    const amount = parseFloat(rawAmount);
    const type = typeIn.value;
    const date = dateIn.value || new Date().toISOString().slice(0,10);

    // Validation
    if(!title){
      alert('Enter a title');
      return;
    }
    if(Number.isNaN(amount)){
      alert('Enter a valid amount');
      return;
    }
    // amount should be positive numeric; type will decide sign
    if(amount < 0){
      alert('Please enter a non-negative amount');
      return;
    }
    if(amount > 1e9){
      alert('Amount too large');
      return;
    }

    const tx = {
      id: Date.now() + Math.random().toString(36).slice(2,7),
      title,
      amount: Number(amount.toFixed(2)),
      type,
      date
    };
    transactions.push(tx);
    save();
    render();
    form.reset();
    dateIn.value = new Date().toISOString().slice(0,10);
  }

  function render(){
    listEl.innerHTML = '';
    if(transactions.length === 0){
      emptyMsg.style.display = 'block';
    } else {
      emptyMsg.style.display = 'none';
    }

    transactions.slice().reverse().forEach(tx => {
      const li = document.createElement('li');
      li.className = 'transaction-item';
      const meta = document.createElement('div');
      meta.className = 'meta';
      const badge = document.createElement('div');
      badge.className = 'badge ' + (tx.type === 'income' ? 'income' : 'expense');
      badge.textContent = tx.type === 'income' ? 'IN' : 'EX';
      const info = document.createElement('div');
      info.innerHTML = `<div style="font-weight:600">${escapeHtml(tx.title)}</div>
                        <div style="font-size:12px;color:#666">${tx.date}</div>`;
      meta.appendChild(badge);
      meta.appendChild(info);

      const right = document.createElement('div');
      right.style.textAlign = 'right';
      const amt = tx.type === 'income' ? tx.amount : tx.amount;
      const sign = tx.type === 'income' ? '+' : '-';
      right.innerHTML = `<div style="font-weight:700">${sign} ₹${amt.toFixed(2)}</div>
                         <div style="font-size:12px;margin-top:6px"><button data-id="${tx.id}" class="del-btn">Delete</button></div>`;

      li.appendChild(meta);
      li.appendChild(right);
      listEl.appendChild(li);
    });

    // delegate delete buttons
    listEl.querySelectorAll('.del-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        transactions = transactions.filter(t => t.id !== id);
        save();
        render();
      });
    });

    updateSummary();
    drawChart();
  }

  function updateSummary(){
    let totalIncome = 0, totalExpense = 0;
    for (const t of transactions){
      if (t.type === 'income') totalIncome += t.amount;
      else totalExpense += t.amount;
    }
    totalIncomeEl.textContent = `₹${totalIncome.toFixed(2)}`;
    totalExpenseEl.textContent = `₹${totalExpense.toFixed(2)}`;
    const bal = totalIncome - totalExpense;
    balanceEl.textContent = `₹${bal.toFixed(2)}`;
    balanceEl.style.color = bal < 0 ? 'var(--expense)' : 'inherit';
  }

  function drawChart(){
    // small bar chart: monthly income vs expense (last 6 months)
    const now = new Date();
    const months = [];
    for (let i=5; i>=0; i--){
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
      months.push({ key, label: d.toLocaleString(undefined,{month:'short',year:'numeric'}) , income:0, expense:0 });
    }
    const map = Object.fromEntries(months.map(m => [m.key, m]));
    for (const t of transactions){
      const d = new Date(t.date);
      if (isNaN(d)) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
      if (map[key]){
        if (t.type === 'income') map[key].income += t.amount;
        else map[key].expense += t.amount;
      }
    }

    // canvas draw
    const w = chartCanvas.width, h = chartCanvas.height;
    ctx.clearRect(0,0,w,h);
    // padding
    const pad = 30;
    const chartW = w - pad*2, chartH = h - pad*2;
    // find max value
    let max = 0;
    months.forEach(m => { max = Math.max(max, m.income, m.expense); });
    if (max === 0) max = 1; // avoid div by zero

    // bar width and spacing
    const groupW = chartW / months.length;
    const barW = Math.min(24, groupW * 0.35);

    // draw grid lines
    ctx.strokeStyle = '#e6eef7';
    ctx.lineWidth = 1;
    const gridLines = 4;
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#666';
    for (let i=0;i<=gridLines;i++){
      const y = pad + (chartH * i / gridLines);
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(pad + chartW, y);
      ctx.stroke();
      // label
      const v = (max * (1 - i / gridLines));
      ctx.fillText(v.toFixed(0), 4, y + 4);
    }

    // draw bars
    months.forEach((m, idx) => {
      const xCenter = pad + idx * groupW + groupW/2;
      // income (left)
      const incH = (m.income / max) * chartH;
      const incX = xCenter - barW - 4;
      const incY = pad + (chartH - incH);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--income').trim() || '#10b981';
      roundRect(ctx, incX, incY, barW, incH, 6);
      ctx.fill();

      // expense (right)
      const expH = (m.expense / max) * chartH;
      const expX = xCenter + 4;
      const expY = pad + (chartH - expH);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--expense').trim() || '#ef4444';
      roundRect(ctx, expX, expY, barW, expH, 6);
      ctx.fill();

      // month label
      ctx.fillStyle = '#444';
      ctx.font = '11px sans-serif';
      ctx.fillText(m.label.split(' ')[0], xCenter - 20, h - 8);
    });

    // legend
    ctx.fillStyle = '#000';
    ctx.font = '12px sans-serif';
    ctx.fillText('Income', w - 150, 18);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--income').trim() || '#10b981';
    roundRect(ctx, w-170, 8, 12, 12, 3); ctx.fill();
    ctx.fillStyle = '#000';
    ctx.fillText('Expense', w - 80, 18);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--expense').trim() || '#ef4444';
    roundRect(ctx, w-100, 8, 12, 12, 3); ctx.fill();
  }

  // helper to draw rounded rect
  function roundRect(c, x, y, w, h, r){
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function save(){
    try{
      localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    }catch(e){
      console.error('Failed to save', e);
    }
  }

  function load(){
    try{
      const raw = localStorage.getItem(STORAGE_KEY);
      if(!raw) return [];
      return JSON.parse(raw);
    }catch(e){
      console.error('Failed to load', e);
      return [];
    }
  }

  function exportCSV(){
    if(transactions.length === 0){
      alert('No transactions to export');
      return;
    }
    const rows = [['id','title','type','amount','date']];
    for(const t of transactions){
      rows.push([t.id, t.title, t.type, t.amount, t.date]);
    }
    const csv = rows.map(r => r.map(cell => `"${String(cell).replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'transactions.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function clearAll(){
    if(!confirm('Clear all transactions?')) return;
    transactions = [];
    save();
    render();
  }

  function escapeHtml(s){
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  // initial render
  render();

})();
