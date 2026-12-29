const modal = document.getElementById('modalBackdrop');
const openModal = () => {
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  modal.querySelector('input').focus();
};
const closeModal = () => {
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
};

document.getElementById('addTransaction').addEventListener('click', openModal);
document.getElementById('closeModal').addEventListener('click', closeModal);
modal.addEventListener('click', (event) => {
  if (event.target === modal) closeModal();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeModal();
});

document.querySelectorAll('.range-toggle button').forEach((button) => {
  button.addEventListener('click', () => {
    button.parentElement.querySelectorAll('button').forEach((item) => item.classList.remove('active'));
    button.classList.add('active');
  });
});

document.querySelectorAll('.nav-item').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach((item) => item.classList.remove('active'));
    button.classList.add('active');
  });
});

document.getElementById('transactionForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const merchant = form.get('merchant');
  const amount = Number(form.get('amount'));
  if (!merchant || !amount) return;

  const tbody = document.querySelector('tbody');
  const row = document.createElement('tr');
  row.innerHTML = `
    <td><div class="transaction"><i class="merchant" style="background:#6f8b7f">${merchant[0].toUpperCase()}</i><div><strong>${merchant}</strong><small>New transaction</small></div></div></td>
    <td><span class="category-pill">${form.get('category')}</span></td>
    <td>Dec 29, 2026</td>
    <td class="amount ${amount > 0 ? 'positive-amount' : ''}">${amount > 0 ? '+' : '-'}$${Math.abs(amount).toFixed(2)}</td>`;
  tbody.prepend(row);
  event.currentTarget.reset();
  closeModal();
});
