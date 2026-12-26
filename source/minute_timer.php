<?php include("header.php"); ?>

<style>
#minute-timer { max-width: 620px; margin: 24px auto; padding: 24px 16px; box-sizing: border-box; text-align: center; border: 2px solid #cbd5e1; border-radius: 14px; background: #f4f7fa; color: #182c40; transition: background-color .25s, border-color .25s, color .25s; }
#minute-timer[data-state="running"] { background: #e8f3ff; border-color: #3478be; color: #123f73; }
#minute-timer[data-state="finished"] { background: #b91c1c; border-color: #991b1b; color: #fff; }
#minute-timer #minute-timer-display { display: block; font: 700 clamp(56px, 15vw, 104px)/1.15 system-ui, sans-serif; font-variant-numeric: tabular-nums; letter-spacing: .03em; margin: 16px 0 8px; color: inherit; }
#minute-timer #minute-timer-status { display: block; font-size: 1.1rem; font-weight: 700; min-height: 1.6em; margin: 0 0 24px; color: inherit; }
#minute-timer .minute-timer-buttons { display: flex; justify-content: center; flex-wrap: wrap; gap: 12px; }
#minute-timer button { appearance: none; font: inherit; font-weight: 700; min-height: 52px; flex: 1 1 120px; max-width: 200px; border: 2px solid #175a99; border-radius: 8px; padding: 12px 16px; cursor: pointer; background: #175a99; color: white; box-shadow: none; }
#minute-timer button#minute-timer-reset { background: white; color: #24364a; border-color: #64748b; }
#minute-timer button:disabled { opacity: .6; cursor: default; }
#minute-timer button:focus-visible { outline: 3px solid #111; outline-offset: 3px; }
</style>

<div id="minute-timer" data-state="ready">
  <span id="minute-timer-display" role="timer" aria-live="off" aria-label="残り時間">01:00</span>
  <span id="minute-timer-status" role="status">スタートを押してください</span>
  <div class="minute-timer-buttons">
    <button type="button" id="minute-timer-start">スタート</button>
    <button type="button" id="minute-timer-reset">リセット</button>
  </div>
</div>
<noscript><p>タイマーを使用するにはJavaScriptを有効にしてください。</p></noscript>

<script>
(function () {
  const panel = document.getElementById('minute-timer');
  const display = document.getElementById('minute-timer-display');
  const status = document.getElementById('minute-timer-status');
  const start = document.getElementById('minute-timer-start');
  const reset = document.getElementById('minute-timer-reset');
  let deadline = 0;
  let interval = null;

  function stop() {
    if (interval !== null) clearInterval(interval);
    interval = null;
    deadline = 0;
  }

  function render(seconds) {
    display.textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  }

  function tick() {
    if (interval === null) return;
    const remaining = Math.max(0, deadline - Date.now());
    render(Math.ceil(remaining / 1000));
    if (remaining === 0) {
      stop();
      panel.dataset.state = 'finished';
      status.textContent = '終了！ 1分経過しました';
      start.disabled = false;
    }
  }

  start.addEventListener('click', function () {
    if (interval !== null) return;
    deadline = Date.now() + 60000;
    panel.dataset.state = 'running';
    status.textContent = '計測中';
    start.disabled = true;
    render(60);
    interval = setInterval(tick, 100);
  });

  reset.addEventListener('click', function () {
    stop();
    panel.dataset.state = 'ready';
    status.textContent = 'スタートを押してください';
    start.disabled = false;
    render(60);
  });

  document.addEventListener('visibilitychange', tick);
  window.addEventListener('pageshow', tick);
})();
</script>

<p><a href="/#tools">便利ツール一覧へ戻る</a></p>

<?php include("footer.php"); ?>
