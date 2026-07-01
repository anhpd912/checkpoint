const captchaImg = document.getElementById('captcha');
const reloadBtn = document.getElementById('reloadCaptcha');
const form = document.getElementById('lookup-form');
const submitBtn = document.getElementById('submitBtn');
const resultEl = document.getElementById('result');
const sbdInput = document.getElementById('soBaoDanh');
const codeInput = document.getElementById('confirmCode');

const SBD_PATTERN = /^[0-9]{1,15}$/;

function loadCaptcha() {
  captchaImg.src = '/api/captcha?t=' + Date.now();
}

function showResult(message, kind) {
  resultEl.textContent = message;
  resultEl.className = kind || '';
}

function clearResult() {
  resultEl.textContent = '';
  resultEl.className = '';
}

reloadBtn.addEventListener('click', () => {
  loadCaptcha();
  codeInput.value = '';
  codeInput.focus();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearResult();

  const soBaoDanh = sbdInput.value.trim();
  const confirmCode = codeInput.value.trim();

  if (!SBD_PATTERN.test(soBaoDanh)) {
    showResult('Số báo danh không hợp lệ (chỉ gồm chữ số)', 'error');
    sbdInput.focus();
    return;
  }
  if (!confirmCode) {
    showResult('Vui lòng nhập mã xác nhận', 'error');
    codeInput.focus();
    return;
  }

  submitBtn.disabled = true;
  showResult('Đang tra cứu...', '');

  try {
    const res = await fetch('/api/tra-cuu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soBaoDanh, confirmCode }),
    });
    const data = await res.json();

    if (data.success) {
      const parts = [];
      if (data.hoTen) parts.push(data.hoTen);
      parts.push('Điểm thi: ' + data.diemThi);
      showResult(parts.join(' — '), 'success');
    } else {
      showResult(data.message || 'Tra cứu không thành công', 'error');
    }

    if (data.captchaExpired) {
      loadCaptcha();
      codeInput.value = '';
      codeInput.focus();
    }
  } catch (err) {
    showResult('Không thể kết nối tới máy chủ, vui lòng thử lại', 'error');
  } finally {
    submitBtn.disabled = false;
  }
});

loadCaptcha();
