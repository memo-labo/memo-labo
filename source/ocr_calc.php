<?php include("header.php"); ?>

<p>契約電力・設備容量・CT一次電流・倍率などから、OCR（過電流継電器）の限時要素（51）と瞬時要素（50）の二次側電流を概算する計算ツールです。</p>

<div class="article-summary">
<span class="article-summary-title">計算条件</span>
<ul><li>三相6.6kV</li><li>CT二次定格電流5A</li></ul>
</div>
<div class="article-warning"><span class="article-warning-title">注意</span>計算結果は概算値です。実際の整定値はこの計算だけで決めず、負荷実態・機器の仕様・保護協調曲線を確認してください。</div>

<div id="ocr-calc" style="max-width:680px;margin:24px 0;padding:20px;background:#fff;border:1px solid #d8e0e6;border-radius:10px;box-sizing:border-box;">
  <h2 id="time-element">限時要素（51）タップ計算</h2>
  <form id="ocr-time" name="ocr">
    <label for="ocr-kw"><strong>契約電力（kW）</strong></label><br>
    <input id="ocr-kw" name="kw" type="number" inputmode="decimal" step="any" value="200" style="width:100%;max-width:320px;padding:10px;margin:6px 0 14px;box-sizing:border-box;"><br>
    <label for="ocr-pf"><strong>力率（cosφ）</strong></label><br>
    <input id="ocr-pf" name="pf" type="number" inputmode="decimal" step="any" min="0.1" max="1" value="0.9" style="width:100%;max-width:320px;padding:10px;margin:6px 0 14px;box-sizing:border-box;"><br>
    <label for="ocr-ct"><strong>CT一次（A）</strong></label><br>
    <input id="ocr-ct" name="Ict1" type="number" inputmode="decimal" step="any" value="30" style="width:100%;max-width:320px;padding:10px;margin:6px 0 14px;box-sizing:border-box;"><br>
    <label for="ocr-rate"><strong>整定倍率（倍）</strong></label><br>
    <input id="ocr-rate" name="rate" type="number" inputmode="decimal" step="any" value="1.5" style="width:100%;max-width:320px;padding:10px;margin:6px 0 14px;box-sizing:border-box;"><br>
    <button type="submit">計算</button>
    <p><strong>二次側計算値：</strong> <output id="ocr-time-result" name="Itap" for="ocr-kw ocr-pf ocr-ct ocr-rate" aria-live="polite">―</output> A</p>
    <p id="ocr-time-message" role="status"></p>
  </form>
  <h2 id="instant-element">瞬時要素（50）概算計算（定格電流×倍率）</h2>
  <form id="ocr-instant" name="I50">
    <label for="ocr-kva"><strong>設備容量（kVA）</strong></label><br>
    <input id="ocr-kva" name="kva" type="number" inputmode="decimal" step="any" value="800" style="width:100%;max-width:320px;padding:10px;margin:6px 0 14px;box-sizing:border-box;"><br>
    <label for="ocr-instant-ct"><strong>CT一次（A）</strong></label><br>
    <input id="ocr-instant-ct" name="Ict1" type="number" inputmode="decimal" step="any" value="100" style="width:100%;max-width:320px;padding:10px;margin:6px 0 14px;box-sizing:border-box;"><br>
    <label for="ocr-instant-rate"><strong>倍率（倍）</strong></label><br>
    <input id="ocr-instant-rate" name="rate" type="number" inputmode="decimal" step="any" value="10" style="width:100%;max-width:320px;padding:10px;margin:6px 0 14px;box-sizing:border-box;"><br>
    <button type="submit">計算</button>
    <p><strong>二次側計算値：</strong> <output id="ocr-instant-result" name="Itap" for="ocr-kva ocr-instant-ct ocr-instant-rate" aria-live="polite">―</output> A</p>
    <p id="ocr-instant-message" role="status"></p>
  </form>
</div>

<script>
(function () {
  const el = id => document.getElementById(id);
  const value = id => parseFloat(el(id).value);
  const positive = value => Number.isFinite(value) && value > 0;
  const bind = (formId, resultId, messageId, calculate) => {
    const form = el(formId), result = el(resultId), message = el(messageId);
    function reset() { result.textContent = '―'; message.textContent = ''; }
    form.addEventListener('input', reset);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const computed = calculate();
      if (!Number.isFinite(computed) || computed <= 0) {
        result.textContent = '―';
        message.textContent = '入力値を確認してください。';
        return;
      }
      result.textContent = computed.toFixed(1);
      message.textContent = '';
    });
  };
  bind('ocr-time', 'ocr-time-result', 'ocr-time-message', () => {
    const kw = value('ocr-kw'), pf = value('ocr-pf'), Ict1 = value('ocr-ct'), rate = value('ocr-rate');
    if (![kw, pf, Ict1, rate].every(positive) || pf < 0.1 || pf > 1) return NaN;
    return (kw / (1.732 * 6.6 * pf)) * (5 / Ict1) * rate;
  });
  bind('ocr-instant', 'ocr-instant-result', 'ocr-instant-message', () => {
    const kva = value('ocr-kva'), Ict1 = value('ocr-instant-ct'), rate = value('ocr-instant-rate');
    if (![kva, Ict1, rate].every(positive)) return NaN;
    return (kva / (1.732 * 6.6)) * (5 / Ict1) * rate;
  });
})();
</script>

<p><a href="/ocr.php">OCR（過電流継電器）の解説記事へ</a> ｜ <a href="/#tools">便利ツール一覧へ戻る</a></p>

<?php include("footer.php"); ?>
