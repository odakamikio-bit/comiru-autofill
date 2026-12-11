// ==UserScript==
// @name         Comiru Autofill
// @version      1.0.1
// @description  Comiru指導報告書の一部項目オートフィル
// @match        https://comiru.jp/*/reports/new/compose*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/odakamikio-bit/comiru-autofill/main/comiru-autofill.user.js
// @downloadURL  https://raw.githubusercontent.com/odakamikio-bit/comiru-autofill/main/comiru-autofill.user.js
// ==/UserScript==
(async () => {
  "use strict";

  // URLから生徒ごとの設定を取得
  const params = new URLSearchParams(window.location.hash.slice(1));

  // 自動入力用URLでなければ何もしない
  if (!params.has("subject")) {
    return;
  }

  const subjects = (params.get("subject") || "")
    .split(",")
    .map(subject => subject.trim())
    .filter(Boolean);

  const weekday = params.get("weekday");
  const startTime = params.get("start");
  const duration = Number(params.get("duration"));

  // パラメータの確認
  if (
    subjects.length === 0 ||
    !weekday ||
    !startTime ||
    !Number.isInteger(duration) ||
    duration <= 0
  ) {
    console.error("URLパラメータが不足、または不正です");
    return;
  }

  // 共通設定
  const delay = 14;

  const wait = (ms) =>
    new Promise(resolve => setTimeout(resolve, ms));

  // ページの読み込みを待つ
  async function waitForPage() {
    for (let i = 0; i < 100; i++) {
      const field = document.querySelector(".subject-show-list");
      const list = document.querySelector(".subject-select-list");
      const status = document.querySelector('select[name="status"]');

      if (
        field &&
        list &&
        status &&
        window.jQuery &&
        window.jQuery(status).data("select2")
      ) {
        return;
      }

      await wait(200);
    }

    throw new Error("ページの読み込みがタイムアウトしました");
  }

  // 日付のフォーマット
  function formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  // 時刻のフォーマット
  function formatTime(date) {
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");

    return `${hours}:${minutes}`;
  }

  // 入力欄に値を設定
  function setInput(name, value) {
    const input = document.querySelector(`input[name="${name}"]`);

    if (!input || input.disabled) {
      throw new Error("入力できません: " + name);
    }

    input.value = value;

    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  try {

    // 1. ページの読み込みを待つ
    await waitForPage();

    // 2. 授業日の計算
    const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
    const targetDay = weekdays.indexOf(weekday);

    if (targetDay === -1) {
      throw new Error("曜日の設定が正しくありません");
    }

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
      throw new Error("開始時刻の設定が正しくありません");
    }

    const date = new Date();
    const diff = (date.getDay() - targetDay + 7) % 7;

    date.setDate(date.getDate() - diff);

    const lessonDate = formatDate(date);

    // 3. 予約送信日時の計算
    const [hours, minutes] = startTime.split(":").map(Number);

    const sendDate = new Date(date);

    sendDate.setHours(hours, minutes + duration + delay, 0, 0);

    const emailDate = formatDate(sendDate);
    const emailTime = formatTime(sendDate);

    // 4. 科目の選択
    const field = document.querySelector(".subject-show-list");
    const list = document.querySelector(".subject-select-list");

    if (!field || !list) {
      throw new Error("科目選択欄が見つかりません");
    }

    if (getComputedStyle(list).display === "none") {
      field.click();
      await wait(200);
    }

    // 指定された科目が存在するか確認
    for (const subject of subjects) {
      const exists = [...document.querySelectorAll(".subject-select-item")]
        .some(el => el.textContent.trim() === subject);

      if (!exists) {
        throw new Error("科目が見つかりません: " + subject);
      }
    }

    // 指定されていない既存科目を解除
    const selectedItems = [
      ...document.querySelectorAll(".subject-show-item")
    ];

    for (const item of selectedItems) {
      if (!subjects.includes(item.textContent.trim())) {
        item.click();
        await wait(200);
      }
    }

    // 指定された科目を選択
    for (const subject of subjects) {
      const selected = [...document.querySelectorAll(".subject-show-item")]
        .some(el => el.textContent.trim() === subject);

      if (selected) continue;

      const item = [...document.querySelectorAll(".subject-select-item")]
        .find(el => el.textContent.trim() === subject);

      if (!item) {
        throw new Error("科目が見つかりません: " + subject);
      }

      item.click();
      await wait(200);
    }

    // 科目選択メニューを閉じる
    if (getComputedStyle(list).display !== "none") {
      field.click();
      await wait(200);
    }

    // 5. 授業開始日・開始時刻の入力
    setInput("date_start", lessonDate);
    setInput("time_start", startTime);

    // 6. 公開有無を「公開」に変更
    const status = document.querySelector('select[name="status"]');

    if (!status) {
      throw new Error("公開有無の選択欄が見つかりません");
    }

    const emailGroup = document.querySelector("#form-group-email");

    if (
      status.value !== "published" ||
      !emailGroup ||
      !emailGroup.getClientRects().length
    ) {
      window.jQuery(status).select2("open");

      await wait(300);

      const option = [...document.querySelectorAll(".select2-results__option")]
        .find(el => el.textContent.trim() === "公開");

      if (!option) {
        throw new Error("公開の選択肢が見つかりません");
      }

      window.jQuery(option).trigger("mouseup");

      await wait(300);
    }

    // 7. 予約送信のチェックをON
    const scheduled = document.querySelector("#is-scheduled");

    if (!scheduled || !scheduled.getClientRects().length) {
      throw new Error("予約送信欄が表示されていません");
    }

    if (!scheduled.checked) {
      scheduled.click();
      await wait(200);
    }

    // 8. 予約送信日時の入力
    setInput("email_date", emailDate);
    setInput("email_time", emailTime);

    // 9. 入力結果の確認
    await wait(200);

    const expectedInputs = {
      date_start: lessonDate,
      time_start: startTime,
      email_date: emailDate,
      email_time: emailTime
    };

    for (const [name, value] of Object.entries(expectedInputs)) {
      const input = document.querySelector(`input[name="${name}"]`);

      if (!input || input.value !== value) {
        throw new Error("入力結果が一致しません: " + name);
      }
    }

    const actualSubjects = [
      ...document.querySelectorAll(".subject-show-item")
    ].map(el => el.textContent.trim());

    if (
      actualSubjects.length !== subjects.length ||
      !subjects.every(subject => actualSubjects.includes(subject))
    ) {
      throw new Error("科目の選択結果が一致しません");
    }

    if (status.value !== "published" || !scheduled.checked) {
      throw new Error("公開・予約送信の設定を確認してください");
    }

    // 10. 入力結果の表示
    console.table({
      "科目": subjects.join("、"),
      "授業日": lessonDate,
      "開始時刻": startTime,
      "授業時間": duration + "分",
      "公開有無": "公開",
      "予約送信": "ON",
      "予約送信日": emailDate,
      "予約送信時刻": emailTime
    });

    if (sendDate <= new Date()) {
      console.warn("予約送信日時が過去になっています");
    }

    console.log("Comiru Autofill: 自動入力完了");

  } catch (error) {
    console.error("Comiru Autofill:", error.message);

    alert(
      "自動入力に失敗しました。\n" +
      error.message +
      "\n入力内容を確認してください。"
    );
  }

})();
