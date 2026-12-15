import { S } from '../lib/strings.js';
import { APP_VERSION, checkForUpdate } from '../lib/update.js';

export function renderKhac(root) {
  root.innerHTML = `
    <div class="khac-stack">
      <section class="group">
        <h2 class="group__title">${S.categoryMgr.title}</h2>
        <a class="row row--link" href="#danhmuc?returnHash=%23khac"><span>${S.categoryMgr.title}</span><span class="row__value">›</span></a>
      </section>
      <section class="group">
        <h2 class="group__title">${S.report.moreGroupTitle}</h2>
        <a class="row row--link" href="#baocao?view=annualBars"><span>${S.report.annualReportTitle}</span><span class="row__value">›</span></a>
        <a class="row row--link" href="#baocao?view=yearly"><span>${S.report.annualCategoryTitle}</span><span class="row__value">›</span></a>
        <a class="row row--link" href="#baocao?view=allTime"><span>${S.report.allTimeTableTitle}</span><span class="row__value">›</span></a>
        <a class="row row--link" href="#baocao?view=balance"><span>${S.report.balanceChange}</span><span class="row__value">›</span></a>
      </section>
      <section class="group">
        <h2 class="group__title">${S.about}</h2>
        <div class="row"><span>${S.version}</span><span class="row__value">${APP_VERSION}</span></div>
        <button class="row row--button" id="btn-check-update" type="button">${S.checkUpdate}</button>
        <p class="hint" id="update-status" aria-live="polite"></p>
      </section>
    </div>`;
  const btn = root.querySelector('#btn-check-update');
  const status = root.querySelector('#update-status');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    status.textContent = S.checking;
    status.textContent = await checkForUpdate();
    btn.disabled = false;
  });
}
