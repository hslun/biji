const state = {
  items: [],
  total: 0,
  tags: [],
  stats: null,
  selectedTags: [],
  qaMedia: [],
  activeTagFilters: [],
  sortMode: "copy_desc",
  page: 1,
  pageSize: 20,
  totalPages: 1,
  heroConfig: null,
  selectedItemIds: [],
  editingItemId: "",
  editingDraft: null,
  tagDisplayDraft: [],
  draggingTagId: "",
  tagReplaceContext: null,
  debounceTimer: null,
  confirmResolver: null,
  activePreviewUrl: "",
};

const elements = {
  searchInput: document.getElementById("searchInput"),
  resultList: document.getElementById("resultList"),
  resultMeta: document.getElementById("resultMeta"),
  selectPageBtn: document.getElementById("selectPageBtn"),
  clearSelectionBtn: document.getElementById("clearSelectionBtn"),
  deleteSelectedBtn: document.getElementById("deleteSelectedBtn"),
  deleteFilteredBtn: document.getElementById("deleteFilteredBtn"),
  heroSubhead: document.getElementById("heroSubhead"),
  editHeroBtn: document.getElementById("editHeroBtn"),
  pagination: document.getElementById("pagination"),
  activeFilter: document.getElementById("activeFilter"),
  qaForm: document.getElementById("qaForm"),
  qaModalTitle: document.getElementById("qaModalTitle"),
  formTitle: document.getElementById("formTitle"),
  itemId: document.getElementById("itemId"),
  questionInput: document.getElementById("questionInput"),
  answerInput: document.getElementById("answerInput"),
  qaMediaInput: document.getElementById("qaMediaInput"),
  qaMediaPreview: document.getElementById("qaMediaPreview"),
  tagInput: document.getElementById("tagInput"),
  selectedTags: document.getElementById("selectedTags"),
  tagSuggestions: document.getElementById("tagSuggestions"),
  tagList: document.getElementById("tagList"),
  tagListWrap: document.getElementById("tagListWrap"),
  statsGrid: document.getElementById("statsGrid"),
  clearTagFilterBtn: document.getElementById("clearTagFilterBtn"),
  manageVisibleTagsBtn: document.getElementById("manageVisibleTagsBtn"),
  resetBtn: document.getElementById("resetBtn"),
  openQaModalBtn: document.getElementById("openQaModalBtn"),
  qaAddTagBtn: document.getElementById("qaAddTagBtn"),
  newTagBtn: document.getElementById("newTagBtn"),
  templateBtn: document.getElementById("templateBtn"),
  exportBtn: document.getElementById("exportBtn"),
  importInput: document.getElementById("importInput"),
  sortSelect: document.getElementById("sortSelect"),
  pageSizeSelect: document.getElementById("pageSizeSelect"),
  toast: document.getElementById("toast"),
  tagModal: document.getElementById("tagModal"),
  tagModalClose: document.getElementById("tagModalClose"),
  tagForm: document.getElementById("tagForm"),
  tagEditId: document.getElementById("tagEditId"),
  tagNameInput: document.getElementById("tagNameInput"),
  tagCancelBtn: document.getElementById("tagCancelBtn"),
  tagDeleteBtn: document.getElementById("tagDeleteBtn"),
  tagModalTitle: document.getElementById("tagModalTitle"),
  tagDisplayModal: document.getElementById("tagDisplayModal"),
  tagDisplayModalClose: document.getElementById("tagDisplayModalClose"),
  tagDisplaySelectAllBtn: document.getElementById("tagDisplaySelectAllBtn"),
  tagDisplaySelectNoneBtn: document.getElementById("tagDisplaySelectNoneBtn"),
  tagDisplayCancelBtn: document.getElementById("tagDisplayCancelBtn"),
  tagDisplaySaveBtn: document.getElementById("tagDisplaySaveBtn"),
  tagDisplayList: document.getElementById("tagDisplayList"),
  tagReplaceModal: document.getElementById("tagReplaceModal"),
  tagReplaceModalClose: document.getElementById("tagReplaceModalClose"),
  tagReplaceCancelBtn: document.getElementById("tagReplaceCancelBtn"),
  tagReplaceConfirmBtn: document.getElementById("tagReplaceConfirmBtn"),
  tagReplaceMessage: document.getElementById("tagReplaceMessage"),
  tagReplaceSelect: document.getElementById("tagReplaceSelect"),
  confirmModal: document.getElementById("confirmModal"),
  confirmClose: document.getElementById("confirmClose"),
  confirmCancel: document.getElementById("confirmCancel"),
  confirmOk: document.getElementById("confirmOk"),
  confirmMessage: document.getElementById("confirmMessage"),
  confirmTitle: document.getElementById("confirmTitle"),
  importModal: document.getElementById("importModal"),
  importModalClose: document.getElementById("importModalClose"),
  importModalOk: document.getElementById("importModalOk"),
  importSummary: document.getElementById("importSummary"),
  importDetails: document.getElementById("importDetails"),
  mediaPreviewModal: document.getElementById("mediaPreviewModal"),
  mediaPreviewClose: document.getElementById("mediaPreviewClose"),
  mediaPreviewBody: document.getElementById("mediaPreviewBody"),
  mediaPreviewMeta: document.getElementById("mediaPreviewMeta"),
  qaModal: document.getElementById("qaModal"),
  qaModalClose: document.getElementById("qaModalClose"),
  heroModal: document.getElementById("heroModal"),
  heroModalClose: document.getElementById("heroModalClose"),
  heroForm: document.getElementById("heroForm"),
  heroTextInput: document.getElementById("heroTextInput"),
  heroIconInput: document.getElementById("heroIconInput"),
  heroFontInput: document.getElementById("heroFontInput"),
  heroSizeInput: document.getElementById("heroSizeInput"),
  heroColorInput: document.getElementById("heroColorInput"),
  heroResetBtn: document.getElementById("heroResetBtn"),
  heroCancelBtn: document.getElementById("heroCancelBtn"),
  tagContextMenu: document.getElementById("tagContextMenu"),
  tagContextEdit: document.getElementById("tagContextEdit"),
  tagContextDelete: document.getElementById("tagContextDelete"),
};

let activeContextTag = null;
const defaultHeroConfig = {
  text: "只要我够努力，老板迟早会过上他想要的生活。",
  icon: "😂",
  font_family: '"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
  font_size: 16,
  color: "#71685d",
};
const MAX_MEDIA_FILES = 12;
const MAX_MEDIA_FILE_SIZE = 500 * 1024 * 1024;
const MAX_MEDIA_FILE_SIZE_MB = Math.floor(MAX_MEDIA_FILE_SIZE / (1024 * 1024));

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => elements.toast.classList.remove("show"), 1800);
}

async function request(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.detail || "请求失败");
  }
  return response;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightText(value, keyword) {
  const safeValue = escapeHtml(value || "");
  if (!keyword) {
    return safeValue;
  }
  const pattern = new RegExp(`(${escapeRegExp(keyword)})`, "ig");
  return safeValue.replace(pattern, '<mark class="highlight">$1</mark>');
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString("zh-CN", { hour12: false });
}

function normalizeTag(value) {
  return value.trim();
}

function tagTierClass(count) {
  if (count >= 5) {
    return "tier-high";
  }
  if (count >= 2) {
    return "tier-mid";
  }
  return "tier-low";
}

function openTagModal(mode, tag = null) {
  elements.tagForm.reset();
  elements.tagEditId.value = tag?.id || "";
  elements.tagNameInput.value = tag?.name || "";
  elements.tagModalTitle.textContent = mode === "edit" ? "编辑标签" : "新增标签";
  elements.tagDeleteBtn.classList.toggle("hidden", mode !== "edit");
  elements.tagModal.classList.remove("hidden");
  elements.tagModal.setAttribute("aria-hidden", "false");
  setTimeout(() => elements.tagNameInput.focus(), 0);
}

function closeTagModal() {
  elements.tagModal.classList.add("hidden");
  elements.tagModal.setAttribute("aria-hidden", "true");
  elements.tagForm.reset();
  elements.tagDeleteBtn.classList.add("hidden");
}

function openTagDisplayModal() {
  state.tagDisplayDraft = state.tags.map((tag) => ({ ...tag }));
  renderTagDisplayList();
  elements.tagDisplayModal.classList.remove("hidden");
  elements.tagDisplayModal.setAttribute("aria-hidden", "false");
}

function closeTagDisplayModal() {
  elements.tagDisplayModal.classList.add("hidden");
  elements.tagDisplayModal.setAttribute("aria-hidden", "true");
  state.tagDisplayDraft = [];
}

function openTagReplaceModal(tag, stats) {
  const replacements = state.tags.filter((item) => item.id !== tag.id);
  if (!replacements.length) {
    showToast("没有可替换的标签，请先新增一个标签");
    return;
  }
  state.tagReplaceContext = tag;
  elements.tagReplaceMessage.textContent = `标签“${tag.name}”已被 ${stats.referenced} 条问答使用，其中 ${stats.unique_only} 条问答只挂了这一个标签，不能直接删除。请选择一个替换标签后再删除。`;
  const options = replacements
    .map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`)
    .join("");
  elements.tagReplaceSelect.innerHTML = options;
  elements.tagReplaceModal.classList.remove("hidden");
  elements.tagReplaceModal.setAttribute("aria-hidden", "false");
}

function closeTagReplaceModal() {
  elements.tagReplaceModal.classList.add("hidden");
  elements.tagReplaceModal.setAttribute("aria-hidden", "true");
  state.tagReplaceContext = null;
  elements.tagReplaceSelect.innerHTML = "";
}

function openQaModal() {
  elements.qaModal.classList.remove("hidden");
  elements.qaModal.setAttribute("aria-hidden", "false");
  setTimeout(() => elements.questionInput.focus(), 0);
}

function closeQaModal() {
  elements.qaModal.classList.add("hidden");
  elements.qaModal.setAttribute("aria-hidden", "true");
}

function normalizeMediaList(media) {
  if (!media) {
    return [];
  }
  return Array.isArray(media) ? media.filter(Boolean) : [media].filter(Boolean);
}

function replaceMediaAt(media, index, nextItem) {
  return normalizeMediaList(media).map((item, itemIndex) => (itemIndex === index ? nextItem : item));
}

function validateMediaSelection(files, currentCount = 0, replacing = false) {
  if (!files.length) {
    return;
  }
  const nextCount = replacing ? currentCount : currentCount + files.length;
  if (!replacing && nextCount > MAX_MEDIA_FILES) {
    throw new Error(`最多上传 ${MAX_MEDIA_FILES} 个图片或视频`);
  }
  for (const file of files) {
    if (file.size > MAX_MEDIA_FILE_SIZE) {
      throw new Error(`单个图片或视频不能超过 ${MAX_MEDIA_FILE_SIZE_MB}MB`);
    }
  }
}

async function uploadMediaFiles(files) {
  const uploaded = [];
  try {
    for (const file of files) {
      uploaded.push(await uploadMediaFile(file));
    }
  } catch (error) {
    await cleanupDetachedMedia(uploaded);
    throw error;
  }
  return uploaded;
}

function collectRemovableMediaPaths(currentMedia, preservedMedia = []) {
  const preserved = new Set(normalizeMediaList(preservedMedia).map((item) => item?.path).filter(Boolean));
  return normalizeMediaList(currentMedia)
    .map((item) => item?.path)
    .filter((path) => path && !preserved.has(path));
}

async function cleanupDetachedMedia(currentMedia, preservedMedia = []) {
  const paths = collectRemovableMediaPaths(currentMedia, preservedMedia);
  if (!paths.length) {
    return;
  }
  try {
    await request("/api/media/cleanup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paths }),
    });
  } catch (error) {
    console.error(error);
  }
}

function pickMediaFiles({ multiple = false } = {}) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*,video/*";
    input.multiple = multiple;
    input.addEventListener(
      "change",
      () => {
        resolve(Array.from(input.files || []));
      },
      { once: true }
    );
    input.click();
  });
}

function renderMediaMarkup(media, options = {}) {
  const mediaList = normalizeMediaList(media);
  if (!mediaList.length) {
    return options.emptyText ? `<div class="media-empty">${escapeHtml(options.emptyText)}</div>` : "";
  }
  const limit = options.collapsible ? options.visibleCount || 2 : mediaList.length;
  const cards = mediaList
    .map((item, index) => {
      const mediaTagClass = `qa-media-thumb ${options.clickPreview ? "previewable-media" : ""}`;
      const preview = item.kind === "image"
        ? `<img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.name)}" class="${mediaTagClass}" />`
        : `<video src="${escapeHtml(item.url)}" class="${mediaTagClass}" ${options.previewControls === false ? "" : "controls"} preload="metadata"></video>`;
      const actions = options.withActions
        ? `
          <div class="media-actions">
            ${options.showPreviewButton === false ? "" : `<button type="button" class="ghost-btn media-preview-btn" data-media-index="${index}">预览</button>`}
            ${options.showCopyButton === false ? "" : `<button type="button" class="ghost-btn media-copy-btn" data-media-index="${index}">复制地址</button>`}
            ${options.withReplace ? `<button type="button" class="ghost-btn media-replace-btn" data-media-index="${index}">替换</button>` : ""}
            ${options.withRemove ? `<button type="button" class="ghost-btn media-remove-btn" data-media-index="${index}">移除</button>` : ""}
          </div>
        `
        : "";
      return `
        <div class="qa-media-card ${options.collapsible && index >= limit ? "media-card-collapsed hidden" : ""} ${options.clickPreview ? "click-preview-card" : ""}" data-media-index="${index}">
          ${preview}
          <div class="qa-media-meta">
            <strong>${escapeHtml(item.name)}</strong>
            <span>${item.kind === "image" ? "图片" : "视频"}</span>
          </div>
          ${actions}
        </div>
      `;
    })
    .join("");
  const note = options.clickPreview
    ? `<div class="media-interaction-note"><strong>左键预览</strong><span>右键复制</span>${options.showNativeCopyButtons ? `<button type="button" class="ghost-btn media-copy-files-btn">复制全部附件</button>` : ""}</div>`
    : "";
  if (!options.collapsible || mediaList.length <= limit) {
    return `
      <div class="media-collapsible media-collapsible-static" data-expanded="true">
        ${cards}
        ${note}
      </div>
    `;
  }
  return `
    <div class="media-collapsible" data-expanded="false">
      ${cards}
      <button type="button" class="ghost-btn media-expand-toggle">展开其余 ${mediaList.length - limit} 个附件</button>
      ${note}
    </div>
  `;
}

function renderQaMediaPreview() {
  const mediaCount = normalizeMediaList(state.qaMedia).length;
  elements.qaMediaPreview.innerHTML = renderMediaMarkup(state.qaMedia, {
    withActions: true,
    withReplace: true,
    withRemove: true,
    emptyText: "未上传图片或视频",
  });
  bindMediaActions(
    elements.qaMediaPreview,
    state.qaMedia,
    async (index) => {
      const confirmed = await confirmAction("确认移除这个附件？", "移除附件");
      if (!confirmed) {
        return;
      }
      state.qaMedia = normalizeMediaList(state.qaMedia).filter((_, itemIndex) => itemIndex !== index);
      renderQaMediaPreview();
      showToast("附件已移除");
    },
    async (index) => {
      try {
        const files = await pickMediaFiles();
        validateMediaSelection(files, mediaCount, true);
        if (!files.length) {
          return;
        }
        const [uploaded] = await uploadMediaFiles([files[0]]);
        state.qaMedia = replaceMediaAt(state.qaMedia, index, uploaded);
        renderQaMediaPreview();
        showToast("附件已替换");
      } catch (error) {
        showToast(error.message);
      }
    }
  );
}

async function copyMediaContent(media) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("当前浏览器不支持直接复制图片或视频");
  }
  const response = await fetch(media.url);
  if (!response.ok) {
    throw new Error("媒体读取失败");
  }
  const blob = await response.blob();
  const mimeType = blob.type || (media.kind === "image" ? "image/png" : "video/mp4");
  await navigator.clipboard.write([new ClipboardItem({ [mimeType]: blob })]);
  showToast(media.kind === "image" ? "图片已复制" : "视频已复制");
}

function bindMediaActions(container, media, onRemove, onReplace, options = {}) {
  const mediaList = normalizeMediaList(media);
  if (!container || !mediaList.length) {
    return;
  }
  if (options.clickPreview) {
    container.querySelectorAll(".click-preview-card").forEach((card) => {
      card.addEventListener("click", (event) => {
        if (event.target.closest("button")) {
          return;
        }
        const index = Number(card.dataset.mediaIndex);
        const item = mediaList[index];
        if (state.activePreviewUrl === item.url && !elements.mediaPreviewModal.classList.contains("hidden")) {
          closeMediaPreview();
          return;
        }
        openMediaPreview(item);
      });
      card.addEventListener("contextmenu", async (event) => {
        event.preventDefault();
        const index = Number(card.dataset.mediaIndex);
        try {
          await copyMediaContent(mediaList[index]);
        } catch (error) {
          showToast(error.message);
        }
      });
    });
  }
  container.querySelectorAll(".media-preview-btn").forEach((button) => {
    button.addEventListener("click", () => openMediaPreview(mediaList[Number(button.dataset.mediaIndex)]));
  });
  container.querySelectorAll(".media-copy-btn").forEach((button) => {
    button.addEventListener("click", async () => {
      const item = mediaList[Number(button.dataset.mediaIndex)];
      await copyPlainText(`${window.location.origin}${item.url}`, "媒体地址已复制");
    });
  });
  container.querySelectorAll(".media-replace-btn").forEach((button) => {
    button.addEventListener("click", async () => {
      await onReplace?.(Number(button.dataset.mediaIndex));
    });
  });
  container.querySelectorAll(".media-remove-btn").forEach((button) => {
    button.addEventListener("click", async () => {
      await onRemove?.(Number(button.dataset.mediaIndex));
    });
  });
  container.querySelectorAll(".media-copy-files-btn").forEach((button) => {
    button.addEventListener("click", async () => {
      await options.onCopyFiles?.();
    });
  });
}

function openMediaPreview(media) {
  if (!media) {
    return;
  }
  state.activePreviewUrl = media.url;
  elements.mediaPreviewBody.innerHTML = media.kind === "image"
    ? `<img src="${escapeHtml(media.url)}" alt="${escapeHtml(media.name)}" class="media-preview-large" />`
    : `<video src="${escapeHtml(media.url)}" class="media-preview-large" controls autoplay></video>`;
  elements.mediaPreviewMeta.innerHTML = `
    <strong>${escapeHtml(media.name)}</strong>
    <span>${media.kind === "image" ? "图片" : "视频"}</span>
  `;
  elements.mediaPreviewModal.classList.remove("hidden");
  elements.mediaPreviewModal.setAttribute("aria-hidden", "false");
  const previewTarget = elements.mediaPreviewBody.querySelector(".media-preview-large");
  if (previewTarget) {
    previewTarget.addEventListener("click", () => {
      closeMediaPreview();
    });
  }
}

function closeMediaPreview() {
  elements.mediaPreviewModal.classList.add("hidden");
  elements.mediaPreviewModal.setAttribute("aria-hidden", "true");
  elements.mediaPreviewBody.innerHTML = "";
  elements.mediaPreviewMeta.innerHTML = "";
  state.activePreviewUrl = "";
}

async function copyPlainText(text, toastMessage = "已复制") {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
  } else {
    const temp = document.createElement("textarea");
    temp.value = text;
    temp.style.position = "fixed";
    temp.style.left = "-9999px";
    document.body.appendChild(temp);
    temp.focus();
    temp.select();
    document.execCommand("copy");
    temp.remove();
  }
  showToast(toastMessage);
}

async function nativeCopyAttachments(itemId) {
  const response = await request(`/api/qa/${itemId}/native-copy-attachments`, { method: "POST" });
  const payload = await response.json();
  showToast(`已复制 ${payload.files} 个附件`);
}

async function uploadMediaFile(file) {
  const formData = new FormData();
  formData.append("file", file);
  const response = await request("/api/media", { method: "POST", body: formData });
  return response.json();
}

function renderHeroConfig() {
  const config = state.heroConfig || defaultHeroConfig;
  const icon = config.icon ? ` <span class="hero-subhead-icon">${escapeHtml(config.icon)}</span>` : "";
  elements.heroSubhead.innerHTML = `<span>${escapeHtml(config.text)}</span>${icon}`;
  elements.heroSubhead.style.fontFamily = config.font_family;
  elements.heroSubhead.style.fontSize = `${config.font_size}px`;
  elements.heroSubhead.style.color = config.color;
}

function fillHeroForm(config) {
  elements.heroTextInput.value = config.text;
  elements.heroIconInput.value = config.icon || "";
  elements.heroFontInput.value = config.font_family;
  elements.heroSizeInput.value = String(config.font_size);
  elements.heroColorInput.value = config.color;
}

function openHeroModal() {
  fillHeroForm(state.heroConfig || defaultHeroConfig);
  elements.heroModal.classList.remove("hidden");
  elements.heroModal.setAttribute("aria-hidden", "false");
  setTimeout(() => elements.heroTextInput.focus(), 0);
}

function closeHeroModal() {
  elements.heroModal.classList.add("hidden");
  elements.heroModal.setAttribute("aria-hidden", "true");
}

function openImportModal(data) {
  elements.importSummary.innerHTML = `
    <div class="import-card"><span>新增</span><strong>${data.inserted}</strong></div>
    <div class="import-card"><span>更新</span><strong>${data.updated}</strong></div>
    <div class="import-card"><span>跳过</span><strong>${data.skipped}</strong></div>
  `;
  elements.importDetails.innerHTML = data.details.length
    ? data.details
        .map(
          (detail) => `
            <div class="import-row">
              <code>第 ${detail.row} 行</code>
              <div>
                <strong>${escapeHtml(detail.question)}</strong>
                ${detail.reason ? `<div class="toolbar-note">${escapeHtml(detail.reason)}</div>` : ""}
              </div>
              <span class="import-badge ${detail.action === "skipped" ? "skipped" : ""}">${detail.action}</span>
            </div>
          `
        )
        .join("")
    : '<div class="tag-empty">这次导入没有处理任何记录。</div>';
  elements.importModal.classList.remove("hidden");
  elements.importModal.setAttribute("aria-hidden", "false");
}

function closeImportModal() {
  elements.importModal.classList.add("hidden");
  elements.importModal.setAttribute("aria-hidden", "true");
}

function confirmAction(message, title = "请确认") {
  elements.confirmTitle.textContent = title;
  elements.confirmMessage.textContent = message;
  elements.confirmModal.classList.remove("hidden");
  elements.confirmModal.setAttribute("aria-hidden", "false");
  return new Promise((resolve) => {
    state.confirmResolver = resolve;
  });
}

function closeConfirmModal(result = false) {
  elements.confirmModal.classList.add("hidden");
  elements.confirmModal.setAttribute("aria-hidden", "true");
  if (state.confirmResolver) {
    state.confirmResolver(result);
    state.confirmResolver = null;
  }
}

async function resetForm(options = {}) {
  const { cleanupMedia = true } = options;
  if (cleanupMedia) {
    await cleanupDetachedMedia(state.qaMedia, state.editingDraft?.initialMedia || []);
  }
  elements.qaForm.reset();
  elements.qaModalTitle.textContent = "新增问答";
  elements.itemId.value = "";
  state.selectedTags = [];
  state.qaMedia = [];
  state.editingItemId = "";
  state.editingDraft = null;
  renderSelectedTags();
  renderTagSuggestions();
  renderQaMediaPreview();
  if (!elements.qaModal.classList.contains("hidden")) {
    elements.questionInput.focus();
  }
}

function startInlineEdit(item) {
  elements.qaModalTitle.textContent = "编辑问答";
  elements.itemId.value = item.id;
  state.editingDraft = {
    id: item.id,
    question: item.question,
    answer: item.answer,
    tags: [...item.tags],
    media: normalizeMediaList(item.media),
    initialMedia: normalizeMediaList(item.media),
    pinned: Boolean(item.pinned),
    favorite: Boolean(item.favorite),
    tagInput: "",
    suggestionIndex: -1,
  };
  state.selectedTags = [...item.tags];
  state.qaMedia = normalizeMediaList(item.media);
  elements.questionInput.value = item.question;
  elements.answerInput.value = item.answer;
  elements.tagInput.value = "";
  renderSelectedTags();
  renderTagSuggestions();
  renderQaMediaPreview();
  openQaModal();
}

async function stopInlineEdit(options = {}) {
  const { cleanupMedia = true } = options;
  state.editingItemId = "";
  state.editingDraft = null;
}

function closeTagContextMenu() {
  elements.tagContextMenu.classList.add("hidden");
  elements.tagContextMenu.setAttribute("aria-hidden", "true");
  activeContextTag = null;
}

function openTagContextMenu(tag, x, y) {
  activeContextTag = tag;
  elements.tagContextMenu.style.left = `${x}px`;
  elements.tagContextMenu.style.top = `${y}px`;
  elements.tagContextMenu.classList.remove("hidden");
  elements.tagContextMenu.setAttribute("aria-hidden", "false");
}

async function copyText(item) {
  await copyPlainText(item.answer, "答案已复制");

  try {
    await request(`/api/qa/${item.id}/copy`, { method: "POST" });
    await fetchList();
  } catch (error) {
    console.error(error);
  }
}

function syncCollapsibleSection(section, button) {
  const body = section.querySelector(".collapsible-body");
  if (!body) {
    return;
  }
  const collapsed = section.dataset.collapsed === "true";
  body.classList.toggle("hidden", collapsed);
  if (button) {
    button.textContent = collapsed ? "展开" : "收起";
    button.setAttribute("aria-expanded", collapsed ? "false" : "true");
  }
}

function renderSelectedTags() {
  elements.selectedTags.innerHTML = "";
  if (!state.selectedTags.length) {
    elements.selectedTags.innerHTML = '<span class="placeholder-chip">未选择标签</span>';
    return;
  }

  const fragment = document.createDocumentFragment();
  state.selectedTags.forEach((tag) => {
    const chip = document.createElement("span");
    chip.className = "selected-tag-item";
    chip.innerHTML = `
      <span class="selected-chip">${escapeHtml(tag)}</span>
      <button type="button" class="selected-chip-remove" aria-label="删除标签 ${escapeHtml(tag)}">&times;</button>
    `;
    chip.querySelector(".selected-chip-remove").addEventListener("mousedown", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    chip.querySelector(".selected-chip-remove").addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.selectedTags = state.selectedTags.filter((item) => item !== tag);
      renderSelectedTags();
      renderTagSuggestions();
    });
    fragment.appendChild(chip);
  });
  elements.selectedTags.appendChild(fragment);
}

function getTagSuggestions() {
  const keyword = elements.tagInput.value.trim().toLowerCase();
  return state.tags.filter((tag) => {
    if (state.selectedTags.includes(tag.name)) {
      return false;
    }
    return !keyword || tag.name.toLowerCase().includes(keyword);
  });
}

function renderTagSuggestions() {
  const suggestions = getTagSuggestions();
  elements.tagSuggestions.innerHTML = "";
  if (!suggestions.length) {
    elements.tagSuggestions.classList.add("hidden");
    return;
  }

  const fragment = document.createDocumentFragment();
  suggestions.forEach((tag) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "suggestion-item";
    item.textContent = tag.name;
    item.addEventListener("mouseenter", () => item.classList.add("active"));
    item.addEventListener("mouseleave", () => item.classList.remove("active"));
    item.addEventListener("mousedown", (event) => {
      event.preventDefault();
      addSelectedTag(tag.name);
      elements.tagInput.value = "";
      renderTagSuggestions();
      elements.tagInput.focus();
    });
    fragment.appendChild(item);
  });
  elements.tagSuggestions.appendChild(fragment);
  elements.tagSuggestions.classList.remove("hidden");
}

function addSelectedTag(tag) {
  const normalized = normalizeTag(tag);
  if (!normalized || state.selectedTags.includes(normalized)) {
    return;
  }
  state.selectedTags = [...state.selectedTags, normalized];
  renderSelectedTags();
}

function collectModalTags() {
  const pendingTag = normalizeTag(elements.tagInput.value);
  const tags = normalizeTagList([...state.selectedTags, pendingTag]);
  if (pendingTag) {
    state.selectedTags = tags;
    renderSelectedTags();
    elements.tagInput.value = "";
    renderTagSuggestions();
  }
  return tags;
}

function normalizeTagList(tags) {
  const seen = new Set();
  const result = [];
  tags.forEach((tag) => {
    const normalized = normalizeTag(tag);
    if (!normalized) {
      return;
    }
    const key = normalized.toLowerCase();
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    result.push(normalized);
  });
  return result;
}

function getDraftTagSuggestions() {
  if (!state.editingDraft) {
    return [];
  }
  const keyword = state.editingDraft.tagInput.trim().toLowerCase();
  return state.tags.filter((tag) => {
    if (state.editingDraft.tags.includes(tag.name)) {
      return false;
    }
    return !keyword || tag.name.toLowerCase().includes(keyword);
  });
}
function renderStats() {
  const stats = state.stats;
  if (!stats) {
    elements.statsGrid.innerHTML = "";
    return;
  }
  elements.statsGrid.innerHTML = `
    <div class="stats-card"><span>总问答</span><strong>${stats.total}</strong></div>
    <div class="stats-card"><span>标签数</span><strong>${stats.tags}</strong></div>
    <div class="stats-card"><span>置顶</span><strong>${stats.pinned}</strong></div>
    <div class="stats-card"><span>收藏</span><strong>${stats.favorite}</strong></div>
    <div class="stats-card"><span>今日新增</span><strong>${stats.added_today}</strong></div>
    <div class="stats-card"><span>今日更新</span><strong>${stats.updated_today}</strong></div>
  `;
}

async function createTag(name) {
  const response = await request("/api/tags", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return response.json();
}

async function ensureTagsExist(tags) {
  for (const tag of tags) {
    const exists = state.tags.some((item) => item.name.toLowerCase() === tag.toLowerCase());
    if (!exists) {
      await createTag(tag);
    }
  }
}

function renderActiveFilter() {
  elements.clearTagFilterBtn.classList.toggle("hidden", !state.activeTagFilters.length);
  if (!state.activeTagFilters.length) {
    elements.activeFilter.classList.add("hidden");
    elements.activeFilter.innerHTML = "";
    return;
  }
  elements.activeFilter.classList.remove("hidden");
  elements.activeFilter.innerHTML = `
    <span>按标签筛选：</span>
    ${state.activeTagFilters
      .map(
        (tag) => `<span class="filter-chip">${escapeHtml(tag)} <button type="button" data-remove-filter="${escapeHtml(tag)}">×</button></span>`
      )
      .join("")}
    <button type="button" id="clearFilterBtn" class="text-btn">清除全部</button>
  `;
  document.getElementById("clearFilterBtn").addEventListener("click", async () => {
    state.activeTagFilters = [];
    state.page = 1;
    renderActiveFilter();
    renderTagManager();
    await fetchList();
  });
  elements.activeFilter.querySelectorAll("[data-remove-filter]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.activeTagFilters = state.activeTagFilters.filter((item) => item !== button.dataset.removeFilter);
      state.page = 1;
      renderActiveFilter();
      renderTagManager();
      await fetchList();
    });
  });
}

function setActiveTagFilter(tagName, multi = false) {
  if (multi) {
    if (state.activeTagFilters.includes(tagName)) {
      state.activeTagFilters = state.activeTagFilters.filter((item) => item !== tagName);
    } else {
      state.activeTagFilters = [...state.activeTagFilters, tagName];
    }
    return;
  }
  if (state.activeTagFilters.length === 1 && state.activeTagFilters[0] === tagName) {
    state.activeTagFilters = [];
    return;
  }
  state.activeTagFilters = [tagName];
}

function toggleSelectedItem(itemId) {
  if (state.selectedItemIds.includes(itemId)) {
    state.selectedItemIds = state.selectedItemIds.filter((id) => id !== itemId);
  } else {
    state.selectedItemIds = [...state.selectedItemIds, itemId];
  }
}

function renderBatchActions() {
  const count = state.selectedItemIds.length;
  elements.selectPageBtn.textContent = state.items.length && state.items.every((item) => state.selectedItemIds.includes(item.id)) ? "取消全选本页" : "全选本页";
  elements.deleteSelectedBtn.textContent = count ? `批量删除 (${count})` : "批量删除";
  const hasFilter = Boolean(elements.searchInput.value.trim() || state.activeTagFilters.length);
  elements.deleteFilteredBtn.classList.toggle("hidden", !hasFilter || state.total === 0);
}

function renderTagManager() {
  elements.tagList.innerHTML = "";
  const fragment = document.createDocumentFragment();

  if (!state.tags.length) {
    elements.tagList.appendChild(fragment);
    elements.tagList.insertAdjacentHTML("beforeend", '<div class="tag-empty">还没有标签，先新增一个。</div>');
    return;
  }

  const shownTags = state.tags.filter((tag) => tag.visible !== false);
  const visibleTags = shownTags;

  if (!shownTags.length) {
    elements.tagList.appendChild(fragment);
    elements.tagList.insertAdjacentHTML("beforeend", '<div class="tag-empty">当前没有展示中的标签，点“展示标签”去选择。</div>');
    return;
  }

  visibleTags.forEach((tag) => {
    const item = document.createElement("div");
    item.className = `tag-pill ${tagTierClass(tag.count || 0)} ${state.activeTagFilters.includes(tag.name) ? "active" : ""}`;
    item.draggable = true;
    item.dataset.tagId = tag.id;
    item.innerHTML = `
      <button type="button" class="tag-pill-main">${escapeHtml(tag.name)} <span class="tag-count">${tag.count || 0}</span></button>
    `;

    item.querySelector(".tag-pill-main").addEventListener("click", async (event) => {
      setActiveTagFilter(tag.name, event.ctrlKey || event.metaKey);
      state.page = 1;
      renderActiveFilter();
      renderTagManager();
      await fetchList();
    });
    item.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openTagContextMenu(tag, event.clientX, event.clientY);
    });
    item.addEventListener("dragstart", () => {
      state.draggingTagId = tag.id;
      item.classList.add("dragging");
    });
    item.addEventListener("dragend", () => {
      state.draggingTagId = "";
      item.classList.remove("dragging");
    });
    item.addEventListener("dragover", (event) => {
      event.preventDefault();
      item.classList.add("drag-target");
    });
    item.addEventListener("dragleave", () => {
      item.classList.remove("drag-target");
    });
    item.addEventListener("drop", async (event) => {
      event.preventDefault();
      item.classList.remove("drag-target");
      if (!state.draggingTagId || state.draggingTagId === tag.id) {
        return;
      }
      await moveVisibleTag(state.draggingTagId, tag.id);
    });

    fragment.appendChild(item);
  });

  elements.tagList.appendChild(fragment);
}

function renderTagDisplayList() {
  elements.tagDisplayList.innerHTML = "";
  if (!state.tagDisplayDraft.length) {
    elements.tagDisplayList.innerHTML = '<div class="tag-empty">还没有标签可设置。</div>';
    return;
  }
  const fragment = document.createDocumentFragment();
  state.tagDisplayDraft.forEach((tag) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = `tag-display-row ${tag.visible !== false ? "active" : ""}`;
    row.dataset.tagVisible = tag.id;
    row.innerHTML = `
      <span class="tag-display-check" aria-hidden="true">✓</span>
      <span class="tag-display-name">${escapeHtml(tag.name)}</span>
      <span class="tag-display-count">${tag.count || 0}</span>
    `;
    row.addEventListener("click", () => {
      const current = state.tagDisplayDraft.find((item) => item.id === tag.id);
      if (!current) {
        return;
      }
      current.visible = current.visible === false;
      renderTagDisplayList();
    });
    fragment.appendChild(row);
  });
  elements.tagDisplayList.appendChild(fragment);
}

async function persistTagConfig(tags) {
  const payload = {
    items: tags.map((tag, index) => ({
      id: tag.id,
      visible: tag.visible !== false,
      sort_order: index,
    })),
  };
  const response = await request("/api/tags-config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  state.tags = data.items;
}

async function deleteTagWithGuard(tag) {
  const checkResponse = await request(`/api/tags/${tag.id}/delete-check`);
  const stats = await checkResponse.json();
  if (stats.unique_only > 0) {
    openTagReplaceModal(tag, stats);
    return;
  }
  const confirmed = await confirmAction(`确认删除标签“${tag.name}”？相关问答里的该标签会被移除。`, "删除标签");
  if (!confirmed) {
    return;
  }
  await request(`/api/tags/${tag.id}`, { method: "DELETE" });
  state.selectedTags = state.selectedTags.filter((item) => item !== tag.name);
  state.activeTagFilters = state.activeTagFilters.filter((item) => item !== tag.name);
  if (state.editingDraft) {
    state.editingDraft.tags = state.editingDraft.tags.filter((item) => item !== tag.name);
  }
  closeTagModal();
  await refresh();
  renderSelectedTags();
  renderActiveFilter();
  showToast("标签已删除");
}

async function moveVisibleTag(dragId, targetId) {
  const ordered = [...state.tags];
  const dragIndex = ordered.findIndex((tag) => tag.id === dragId);
  const targetIndex = ordered.findIndex((tag) => tag.id === targetId);
  if (dragIndex < 0 || targetIndex < 0) {
    return;
  }
  const [dragItem] = ordered.splice(dragIndex, 1);
  ordered.splice(targetIndex, 0, dragItem);
  await persistTagConfig(ordered);
  renderTagManager();
  renderTagSuggestions();
  showToast("标签顺序已更新");
}

function renderInlineSuggestions(card) {
  if (!state.editingDraft) {
    return;
  }
  const container = card.querySelector(".inline-suggestions");
  if (!container) {
    return;
  }
  const suggestions = getDraftTagSuggestions().slice(0, 6);
  if (state.editingDraft.suggestionIndex >= suggestions.length) {
    state.editingDraft.suggestionIndex = suggestions.length ? 0 : -1;
  }
  container.innerHTML = "";
  if (!suggestions.length) {
    state.editingDraft.suggestionIndex = -1;
    container.classList.add("hidden");
    return;
  }

  const fragment = document.createDocumentFragment();
  suggestions.forEach((tag, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `suggestion-item ${index === state.editingDraft.suggestionIndex ? "active" : ""}`;
    button.textContent = tag.name;
    button.addEventListener("mouseenter", () => {
      state.editingDraft.suggestionIndex = index;
      container.querySelectorAll(".suggestion-item").forEach((item, itemIndex) => {
        item.classList.toggle("active", itemIndex === index);
      });
    });
    button.addEventListener("mousedown", (event) => {
      event.preventDefault();
      state.editingDraft.tags = [...state.editingDraft.tags, tag.name];
      state.editingDraft.tagInput = "";
      state.editingDraft.suggestionIndex = -1;
      renderList(state.items);
      renderPagination();
    });
    fragment.appendChild(button);
  });
  container.appendChild(fragment);
  container.classList.remove("hidden");
}

function closeInlineSuggestions() {
  document.querySelectorAll(".inline-suggestions").forEach((container) => {
    container.classList.add("hidden");
  });
  if (state.editingDraft) {
    state.editingDraft.suggestionIndex = -1;
  }
}

function renderPagination() {
  elements.pagination.innerHTML = "";
  if (state.totalPages <= 1) {
    return;
  }

  const prevDisabled = state.page <= 1 ? "disabled" : "";
  const nextDisabled = state.page >= state.totalPages ? "disabled" : "";
  elements.pagination.innerHTML = `
    <button id="prevPageBtn" class="ghost-btn" type="button" ${prevDisabled}>上一页</button>
    <span class="pagination-meta">第 ${state.page} / ${state.totalPages} 页</span>
    <label class="pagination-jump">
      <span class="meta-text">跳转</span>
      <input id="jumpPageInput" type="text" inputmode="numeric" placeholder="页码" />
      <button id="jumpPageBtn" class="ghost-btn" type="button">前往</button>
    </label>
    <button id="nextPageBtn" class="ghost-btn" type="button" ${nextDisabled}>下一页</button>
  `;

  const prev = document.getElementById("prevPageBtn");
  const next = document.getElementById("nextPageBtn");
  const jumpInput = document.getElementById("jumpPageInput");
  const jumpBtn = document.getElementById("jumpPageBtn");

  if (prev) {
    prev.addEventListener("click", async () => {
      if (state.page <= 1) {
        return;
      }
      state.page -= 1;
      await fetchList();
    });
  }
  if (next) {
    next.addEventListener("click", async () => {
      if (state.page >= state.totalPages) {
        return;
      }
      state.page += 1;
      await fetchList();
    });
  }

  const jump = async () => {
    const page = Number.parseInt(jumpInput.value, 10);
    if (!page || page < 1 || page > state.totalPages) {
      showToast(`请输入 1 到 ${state.totalPages} 之间的页码`);
      return;
    }
    state.page = page;
    await fetchList();
  };

  jumpBtn.addEventListener("click", jump);
  jumpInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      jump();
    }
  });
}
async function saveInlineEdit(itemId) {
  const question = state.editingDraft.question.trim();
  const answer = state.editingDraft.answer.trim();
  const tags = state.editingDraft.tags;
  if (!question || !answer) {
    showToast("问题和答案不能为空");
    return;
  }
  if (!tags.length) {
    showToast("至少选择一个标签");
    return;
  }
  try {
    await ensureTagsExist(tags);
    await request(`/api/qa/${itemId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        answer,
        tags,
        pinned: state.editingDraft.pinned,
        favorite: state.editingDraft.favorite,
        media: state.editingDraft.media,
      }),
    });
    await stopInlineEdit({ cleanupMedia: false });
    await refresh();
    showToast("已更新");
  } catch (error) {
    showToast(error.message);
  }
}

async function quickToggle(item, field) {
  try {
    await request(`/api/qa/${item.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: item.question,
        answer: item.answer,
        tags: item.tags,
        pinned: field === "pinned" ? !item.pinned : Boolean(item.pinned),
        favorite: field === "favorite" ? !item.favorite : Boolean(item.favorite),
        media: normalizeMediaList(item.media),
      }),
    });
    await refresh();
    showToast(field === "pinned" ? "置顶状态已更新" : "收藏状态已更新");
  } catch (error) {
    showToast(error.message);
  }
}

function renderList(items) {
  const keyword = elements.searchInput.value.trim();
  elements.resultMeta.textContent = `${state.total} 条匹配结果`;
  renderBatchActions();
  elements.resultList.innerHTML = "";

  if (!items.length) {
    elements.resultList.innerHTML = '<div class="result-item empty-state">没有匹配结果</div>';
    return;
  }

  const fragment = document.createDocumentFragment();
  items.forEach((item) => {
    const card = document.createElement("article");
    const isEditing = state.editingItemId === item.id;
    card.className = `result-item ${isEditing ? "editing" : ""} ${state.selectedItemIds.includes(item.id) ? "selected" : ""}`;

    if (isEditing && state.editingDraft) {
      const draftTags = state.editingDraft.tags.length
        ? state.editingDraft.tags
            .map(
              (tag) =>
                `<button type="button" class="selected-chip inline-tag-chip" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)} <span>&times;</span></button>`
            )
            .join("")
        : '<span class="placeholder-chip">未选择标签</span>';
      card.innerHTML = `
        <div class="inline-editor">
          <label>
            <span>问题</span>
            <input class="inline-question" type="text" maxlength="500" value="${escapeHtml(state.editingDraft.question)}" />
          </label>
          <label>
            <span>答案</span>
            <textarea class="inline-answer" rows="5" maxlength="5000">${escapeHtml(state.editingDraft.answer)}</textarea>
          </label>
          <div class="media-field">
            <div class="field-head inline-field-head">
              <span>图片/视频</span>
              <label class="ghost-btn media-upload-btn" for="inlineMediaInput-${item.id}">上传或追加</label>
              <input id="inlineMediaInput-${item.id}" class="inline-media-input" type="file" accept="image/*,video/*" multiple hidden />
            </div>
            <div class="inline-media-preview media-preview-board">${renderMediaMarkup(state.editingDraft.media, { withActions: true, withReplace: true, withRemove: true, emptyText: "未上传图片或视频" })}</div>
          </div>
          <div class="tag-select-field">
            <span>标签</span>
            <div class="selected-tags inline-selected-tags">${draftTags}</div>
            <div class="tag-picker inline-tag-picker">
              <input class="inline-tag-input" type="text" placeholder="输入标签后回车，或选择建议" value="${escapeHtml(state.editingDraft.tagInput)}" />
              <div class="tag-suggestions inline-suggestions hidden"></div>
            </div>
          </div>
          <div class="quick-flags">
            <button class="flag-btn ${state.editingDraft.pinned ? "active" : ""}" data-flag="pinned" type="button">置顶</button>
          </div>
          <div class="item-actions">
            <small>更新于 ${formatTime(item.updated_at)}，Esc 取消，Ctrl+Enter 保存</small>
            <div class="list-actions">
              <button class="primary-btn save-btn" type="button">保存</button>
              <button class="ghost-btn cancel-btn" type="button">取消</button>
              <button class="danger-btn delete-btn" type="button">删除</button>
            </div>
          </div>
        </div>
      `;

      const questionInput = card.querySelector(".inline-question");
      const answerInput = card.querySelector(".inline-answer");
      const tagInput = card.querySelector(".inline-tag-input");
      const mediaInput = card.querySelector(".inline-media-input");

      questionInput.addEventListener("input", (event) => {
        state.editingDraft.question = event.target.value;
      });
      answerInput.addEventListener("input", (event) => {
        state.editingDraft.answer = event.target.value;
      });
      mediaInput.addEventListener("change", async (event) => {
        const files = Array.from(event.target.files || []);
        if (!files.length) {
          return;
        }
        try {
          validateMediaSelection(files, normalizeMediaList(state.editingDraft.media).length);
          const uploaded = await uploadMediaFiles(files);
          state.editingDraft.media = [...normalizeMediaList(state.editingDraft.media), ...uploaded];
          renderList(state.items);
          renderPagination();
          showToast("媒体已上传");
        } catch (error) {
          showToast(error.message);
        } finally {
          mediaInput.value = "";
        }
      });
      tagInput.addEventListener("input", (event) => {
        state.editingDraft.tagInput = event.target.value;
        state.editingDraft.suggestionIndex = -1;
        renderInlineSuggestions(card);
      });
      tagInput.addEventListener("focus", () => {
        state.editingDraft.suggestionIndex = -1;
        renderInlineSuggestions(card);
      });
      tagInput.addEventListener("keydown", (event) => {
        const suggestions = getDraftTagSuggestions().slice(0, 6);
        if (event.key === "ArrowDown") {
          if (!suggestions.length) {
            return;
          }
          event.preventDefault();
          state.editingDraft.suggestionIndex =
            state.editingDraft.suggestionIndex >= suggestions.length - 1 ? 0 : state.editingDraft.suggestionIndex + 1;
          renderInlineSuggestions(card);
          return;
        }
        if (event.key === "ArrowUp") {
          if (!suggestions.length) {
            return;
          }
          event.preventDefault();
          state.editingDraft.suggestionIndex =
            state.editingDraft.suggestionIndex <= 0 ? suggestions.length - 1 : state.editingDraft.suggestionIndex - 1;
          renderInlineSuggestions(card);
          return;
        }
        if (event.key !== "Enter" && event.key !== ",") {
          return;
        }
        event.preventDefault();
        if (suggestions.length && state.editingDraft.suggestionIndex >= 0) {
          const activeSuggestion = suggestions[state.editingDraft.suggestionIndex];
          state.editingDraft.tags = [...state.editingDraft.tags, activeSuggestion.name];
          state.editingDraft.tagInput = "";
          state.editingDraft.suggestionIndex = -1;
          renderList(state.items);
          renderPagination();
          return;
        }
        const tag = normalizeTag(tagInput.value);
        if (!tag || state.editingDraft.tags.includes(tag)) {
          return;
        }
        state.editingDraft.tags = [...state.editingDraft.tags, tag];
        state.editingDraft.tagInput = "";
        state.editingDraft.suggestionIndex = -1;
        renderList(state.items);
        renderPagination();
      });

      [questionInput, answerInput, tagInput].forEach((input) => {
        input.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            void stopInlineEdit();
          }
          if (event.key === "Enter" && event.ctrlKey) {
            event.preventDefault();
            saveInlineEdit(item.id);
          }
        });
      });

      card.querySelectorAll(".inline-tag-chip").forEach((button) => {
        button.addEventListener("click", () => {
          const tag = button.dataset.tag;
          state.editingDraft.tags = state.editingDraft.tags.filter((itemTag) => itemTag !== tag);
          renderList(state.items);
          renderPagination();
        });
      });
      card.querySelectorAll(".flag-btn").forEach((button) => {
        button.addEventListener("click", () => {
          const flag = button.dataset.flag;
          state.editingDraft[flag] = !state.editingDraft[flag];
          renderList(state.items);
          renderPagination();
        });
      });
      card.querySelector(".save-btn").addEventListener("click", () => saveInlineEdit(item.id));
      card.querySelector(".cancel-btn").addEventListener("click", () => {
        void stopInlineEdit();
      });
      bindMediaActions(
        card.querySelector(".inline-media-preview"),
        state.editingDraft.media,
        async (index) => {
          const confirmed = await confirmAction("确认移除这个附件？", "移除附件");
          if (!confirmed) {
            return;
          }
          state.editingDraft.media = normalizeMediaList(state.editingDraft.media).filter((_, itemIndex) => itemIndex !== index);
          renderList(state.items);
          renderPagination();
          showToast("附件已移除");
        },
        async (index) => {
          try {
            const files = await pickMediaFiles();
            validateMediaSelection(files, normalizeMediaList(state.editingDraft.media).length, true);
            if (!files.length) {
              return;
            }
            const [uploaded] = await uploadMediaFiles([files[0]]);
            state.editingDraft.media = replaceMediaAt(state.editingDraft.media, index, uploaded);
            renderList(state.items);
            renderPagination();
            showToast("附件已替换");
          } catch (error) {
            showToast(error.message);
          }
        }
      );
      renderInlineSuggestions(card);
    } else {
      const tags = item.tags.length
        ? `<div class="item-tags">${item.tags
            .map(
              (tag) =>
                `<button type="button" class="tag ${state.activeTagFilters.includes(tag) ? "active" : ""}" data-tag="${escapeHtml(tag)}">${highlightText(tag, keyword)}</button>`
            )
            .join("")}</div>`
        : "";
      const badges = `
        <div class="quick-flags">
          <button class="flag-btn ${item.pinned ? "active" : ""}" data-toggle="pinned" type="button">置顶</button>
        </div>
      `;
      const metaRow = `
        <div class="result-headline">
          <h3 class="result-question">${highlightText(item.question, keyword)}</h3>
          ${tags}
          <small class="result-updated">更新于 ${formatTime(item.updated_at)}</small>
        </div>
      `;
      card.innerHTML = `
        <div class="copy-badge"><span class="copy-badge-icon" aria-hidden="true">🔥</span><span>${item.copy_count || 0}</span></div>
        <label class="select-mark">
          <input class="item-select" type="checkbox" ${state.selectedItemIds.includes(item.id) ? "checked" : ""} />
          <span></span>
        </label>
        ${metaRow}
        <div class="result-answer">${highlightText(item.answer, keyword)}</div>
        <div class="result-media">${renderMediaMarkup(item.media, {
          withActions: true,
          withReplace: true,
          collapsible: true,
          visibleCount: 2,
          clickPreview: true,
          previewControls: false,
          showPreviewButton: false,
          showCopyButton: false,
          showNativeCopyButtons: true,
        })}</div>
        <div class="item-actions">
          <div class="list-actions">
            ${badges}
            <button class="ghost-btn edit-btn" type="button">编辑</button>
            <button class="danger-btn delete-btn" type="button">删除</button>
          </div>
        </div>
      `;
      card.querySelector(".item-select").addEventListener("change", () => {
        toggleSelectedItem(item.id);
        renderList(state.items);
        renderPagination();
      });
      bindMediaActions(
        card.querySelector(".result-media"),
        item.media,
        null,
        async (index) => {
          try {
            const files = await pickMediaFiles();
            validateMediaSelection(files, normalizeMediaList(item.media).length, true);
            if (!files.length) {
              return;
            }
            const [uploaded] = await uploadMediaFiles([files[0]]);
            const nextMedia = replaceMediaAt(item.media, index, uploaded);
            await request(`/api/qa/${item.id}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                question: item.question,
                answer: item.answer,
                tags: item.tags,
                pinned: Boolean(item.pinned),
                favorite: Boolean(item.favorite),
                media: nextMedia,
              }),
            });
            await refresh();
            showToast("附件已替换");
          } catch (error) {
            showToast(error.message);
          }
        },
        {
          clickPreview: true,
          onCopyFiles: async () => {
            await nativeCopyAttachments(item.id);
          },
        }
      );
      const mediaToggle = card.querySelector(".media-expand-toggle");
      if (mediaToggle) {
        mediaToggle.addEventListener("click", () => {
          const wrap = mediaToggle.closest(".media-collapsible");
          const expanded = wrap?.dataset.expanded === "true";
          wrap?.querySelectorAll(".media-card-collapsed").forEach((node) => node.classList.toggle("hidden", expanded));
          if (wrap) {
            wrap.dataset.expanded = expanded ? "false" : "true";
          }
          mediaToggle.textContent = expanded ? `展开其余 ${Math.max(normalizeMediaList(item.media).length - 2, 0)} 个附件` : "收起附件";
        });
      }
      card.querySelector(".result-answer").addEventListener("click", () => copyText(item));
      card.querySelector(".edit-btn").addEventListener("click", () => startInlineEdit(item));
      card.querySelectorAll(".tag").forEach((button) => {
        button.addEventListener("click", async (event) => {
          setActiveTagFilter(button.textContent.trim(), event.ctrlKey || event.metaKey);
          state.page = 1;
          renderActiveFilter();
          renderTagManager();
          await fetchList();
        });
      });
      card.querySelectorAll("[data-toggle]").forEach((button) => {
        button.addEventListener("click", async () => {
          await quickToggle(item, button.dataset.toggle);
        });
      });
    }

    card.querySelector(".delete-btn").addEventListener("click", async () => {
      const confirmed = await confirmAction(`确认删除“${item.question}”？`, "删除问答");
      if (!confirmed) {
        return;
      }
      try {
        await request(`/api/qa/${item.id}`, { method: "DELETE" });
        if (state.editingItemId === item.id) {
          await stopInlineEdit({ cleanupMedia: false });
        }
        await refresh();
        showToast("已删除");
      } catch (error) {
        showToast(error.message);
      }
    });

    fragment.appendChild(card);
  });
  elements.resultList.appendChild(fragment);
}
async function fetchTags() {
  const response = await request("/api/tags");
  const data = await response.json();
  state.tags = data.items;
  renderTagManager();
  renderTagSuggestions();
}

async function fetchStats() {
  const response = await request("/api/stats");
  state.stats = await response.json();
  renderStats();
}

async function fetchHeroConfig() {
  const response = await request("/api/hero-config");
  state.heroConfig = await response.json();
  renderHeroConfig();
}

async function fetchList() {
  const keyword = elements.searchInput.value.trim();
  const query = new URLSearchParams({
    keyword,
    sort: state.sortMode,
    page: String(state.page),
    page_size: String(state.pageSize),
  });
  if (state.activeTagFilters.length) {
    query.set("tag", state.activeTagFilters.join(","));
  }
  const response = await request(`/api/qa?${query.toString()}`);
  const data = await response.json();
  state.items = data.items;
  state.total = data.total;
  state.page = data.page;
  state.pageSize = data.page_size;
  state.totalPages = Math.max(1, Math.ceil(data.total / data.page_size));
  const validIds = new Set(data.items.map((item) => item.id));
  state.selectedItemIds = state.selectedItemIds.filter((id) => validIds.has(id));
  renderList(state.items);
  renderPagination();
}

async function refresh() {
  await Promise.all([fetchTags(), fetchList(), fetchStats(), fetchHeroConfig()]);
}

elements.searchInput.addEventListener("input", () => {
  clearTimeout(state.debounceTimer);
  state.page = 1;
  state.debounceTimer = setTimeout(fetchList, 120);
});

elements.tagInput.addEventListener("input", renderTagSuggestions);
elements.tagInput.addEventListener("focus", renderTagSuggestions);
elements.qaMediaInput.addEventListener("change", async (event) => {
  const files = Array.from(event.target.files || []);
  if (!files.length) {
    return;
  }
  try {
    validateMediaSelection(files, normalizeMediaList(state.qaMedia).length);
    const uploaded = await uploadMediaFiles(files);
    state.qaMedia = [...normalizeMediaList(state.qaMedia), ...uploaded];
    renderQaMediaPreview();
    showToast("媒体已上传");
  } catch (error) {
    showToast(error.message);
  } finally {
    elements.qaMediaInput.value = "";
  }
});
elements.tagInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== ",") {
    return;
  }
  event.preventDefault();
  const tag = normalizeTag(elements.tagInput.value);
  if (!tag) {
    return;
  }
  addSelectedTag(tag);
  elements.tagInput.value = "";
  renderTagSuggestions();
});

document.addEventListener("click", (event) => {
  if (!elements.tagContextMenu.contains(event.target)) {
    closeTagContextMenu();
  }
  if (!elements.tagSuggestions.contains(event.target) && event.target !== elements.tagInput) {
    elements.tagSuggestions.classList.add("hidden");
  }
  if (!event.target.closest(".inline-tag-picker")) {
    closeInlineSuggestions();
  }
  if (event.target.dataset.closeModal === "true") {
    closeTagModal();
  }
  if (event.target.dataset.closeQa === "true") {
    void resetForm();
    closeQaModal();
  }
  if (event.target.dataset.closeHero === "true") {
    closeHeroModal();
  }
  if (event.target.dataset.closeTagReplace === "true") {
    closeTagReplaceModal();
  }
  if (event.target.dataset.closeTagDisplay === "true") {
    closeTagDisplayModal();
  }
  if (event.target.dataset.closeConfirm === "true") {
    closeConfirmModal(false);
  }
  if (event.target.dataset.closeImport === "true") {
    closeImportModal();
  }
  if (event.target.dataset.closeMediaPreview === "true") {
    closeMediaPreview();
  }
});

document.addEventListener("keydown", (event) => {
  if (!elements.tagModal.classList.contains("hidden") && event.key === "Escape") {
    closeTagModal();
  }
  if (!elements.qaModal.classList.contains("hidden") && event.key === "Escape") {
    void resetForm();
    closeQaModal();
  }
  if (!elements.heroModal.classList.contains("hidden") && event.key === "Escape") {
    closeHeroModal();
  }
  if (!elements.tagReplaceModal.classList.contains("hidden") && event.key === "Escape") {
    closeTagReplaceModal();
  }
  if (!elements.tagDisplayModal.classList.contains("hidden") && event.key === "Escape") {
    closeTagDisplayModal();
  }
  if (!elements.confirmModal.classList.contains("hidden") && event.key === "Escape") {
    closeConfirmModal(false);
  }
  if (!elements.importModal.classList.contains("hidden") && event.key === "Escape") {
    closeImportModal();
  }
  if (!elements.mediaPreviewModal.classList.contains("hidden") && event.key === "Escape") {
    closeMediaPreview();
  }
  if (!elements.tagContextMenu.classList.contains("hidden") && event.key === "Escape") {
    closeTagContextMenu();
  }
});

elements.qaForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const tags = collectModalTags();
  if (!tags.length) {
    showToast("至少选择一个标签");
    return;
  }
  const payload = {
    question: elements.questionInput.value.trim(),
    answer: elements.answerInput.value.trim(),
    tags,
    pinned: state.editingDraft?.pinned || false,
    favorite: state.editingDraft?.favorite || false,
    media: state.qaMedia,
  };
  const editingId = elements.itemId.value.trim();

  try {
    await ensureTagsExist(payload.tags);
    await request(
      editingId ? `/api/qa/${editingId}` : "/api/qa",
      {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    await resetForm({ cleanupMedia: false });
    closeQaModal();
    await refresh();
    showToast(editingId ? "已更新" : "已新增");
  } catch (error) {
    showToast(error.message);
  }
});

elements.tagForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const tagId = elements.tagEditId.value;
  const name = elements.tagNameInput.value.trim();
  if (!name) {
    return;
  }

  try {
    if (tagId) {
      const current = state.tags.find((item) => item.id === tagId);
      await request(`/api/tags/${tagId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (current) {
        state.selectedTags = state.selectedTags.map((item) => (item === current.name ? name : item));
        state.activeTagFilters = state.activeTagFilters.map((item) => (item === current.name ? name : item));
        if (state.editingDraft) {
          state.editingDraft.tags = state.editingDraft.tags.map((item) => (item === current.name ? name : item));
        }
      }
      showToast("标签已更新");
    } else {
      await createTag(name);
      showToast("标签已新增");
    }
    closeTagModal();
    await refresh();
    renderSelectedTags();
    renderActiveFilter();
  } catch (error) {
    showToast(error.message);
  }
});

elements.tagDeleteBtn.addEventListener("click", async () => {
  const tagId = elements.tagEditId.value;
  const current = state.tags.find((item) => item.id === tagId);
  if (!tagId || !current) {
    return;
  }
  try {
    await deleteTagWithGuard(current);
  } catch (error) {
    showToast(error.message);
  }
});

elements.resetBtn.addEventListener("click", () => {
  void resetForm();
});
elements.openQaModalBtn.addEventListener("click", () => {
  void stopInlineEdit();
  void resetForm();
  openQaModal();
});
elements.qaAddTagBtn.addEventListener("click", () => openTagModal("create"));
elements.manageVisibleTagsBtn.addEventListener("click", openTagDisplayModal);
elements.editHeroBtn.addEventListener("click", openHeroModal);
elements.clearTagFilterBtn.addEventListener("click", async () => {
  state.activeTagFilters = [];
  state.page = 1;
  renderActiveFilter();
  renderTagManager();
  await fetchList();
});
elements.newTagBtn.addEventListener("click", () => openTagModal("create"));
elements.tagModalClose.addEventListener("click", closeTagModal);
elements.tagDisplayModalClose.addEventListener("click", closeTagDisplayModal);
elements.tagDisplaySelectAllBtn.addEventListener("click", () => {
  state.tagDisplayDraft = state.tagDisplayDraft.map((tag) => ({ ...tag, visible: true }));
  renderTagDisplayList();
});
elements.tagDisplaySelectNoneBtn.addEventListener("click", () => {
  state.tagDisplayDraft = state.tagDisplayDraft.map((tag) => ({ ...tag, visible: false }));
  renderTagDisplayList();
});
elements.tagDisplayCancelBtn.addEventListener("click", closeTagDisplayModal);
elements.tagReplaceModalClose.addEventListener("click", closeTagReplaceModal);
elements.tagReplaceCancelBtn.addEventListener("click", closeTagReplaceModal);
elements.heroModalClose.addEventListener("click", closeHeroModal);
elements.heroCancelBtn.addEventListener("click", closeHeroModal);
elements.heroResetBtn.addEventListener("click", () => fillHeroForm(defaultHeroConfig));
elements.qaModalClose.addEventListener("click", () => {
  void resetForm();
  closeQaModal();
});
elements.tagCancelBtn.addEventListener("click", closeTagModal);
elements.tagDisplaySaveBtn.addEventListener("click", async () => {
  try {
    await persistTagConfig(state.tagDisplayDraft);
    closeTagDisplayModal();
    renderTagManager();
    renderTagSuggestions();
    showToast("展示标签已更新");
  } catch (error) {
    showToast(error.message);
  }
});
elements.tagReplaceConfirmBtn.addEventListener("click", async () => {
  if (!state.tagReplaceContext) {
    return;
  }
  const replacementTagId = elements.tagReplaceSelect.value;
  if (!replacementTagId) {
    showToast("先选择替换标签");
    return;
  }
  try {
    await request(`/api/tags/${state.tagReplaceContext.id}/replace-delete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ replacement_tag_id: replacementTagId }),
    });
    state.selectedTags = state.selectedTags.filter((item) => item !== state.tagReplaceContext.name);
    state.activeTagFilters = state.activeTagFilters.filter((item) => item !== state.tagReplaceContext.name);
    if (state.editingDraft) {
      state.editingDraft.tags = state.editingDraft.tags.filter((item) => item !== state.tagReplaceContext.name);
    }
    closeTagReplaceModal();
    closeTagModal();
    await refresh();
    renderSelectedTags();
    renderActiveFilter();
    showToast("标签已替换并删除");
  } catch (error) {
    showToast(error.message);
  }
});
elements.heroForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    text: elements.heroTextInput.value.trim(),
    icon: elements.heroIconInput.value,
    font_family: elements.heroFontInput.value,
    font_size: Number.parseInt(elements.heroSizeInput.value, 10) || defaultHeroConfig.font_size,
    color: elements.heroColorInput.value,
  };
  if (!payload.text) {
    showToast("文案内容不能为空");
    return;
  }
  try {
    const response = await request("/api/hero-config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    state.heroConfig = await response.json();
    renderHeroConfig();
    closeHeroModal();
    showToast("页头文案已更新");
  } catch (error) {
    showToast(error.message);
  }
});
elements.sortSelect.addEventListener("change", async () => {
  state.sortMode = elements.sortSelect.value;
  state.page = 1;
  await fetchList();
});
elements.pageSizeSelect.addEventListener("change", async () => {
  state.pageSize = Number.parseInt(elements.pageSizeSelect.value, 10);
  state.page = 1;
  await fetchList();
});
elements.selectPageBtn.addEventListener("click", () => {
  const pageIds = state.items.map((item) => item.id);
  const allSelected = pageIds.length && pageIds.every((id) => state.selectedItemIds.includes(id));
  state.selectedItemIds = allSelected
    ? state.selectedItemIds.filter((id) => !pageIds.includes(id))
    : Array.from(new Set([...state.selectedItemIds, ...pageIds]));
  renderList(state.items);
  renderPagination();
});
elements.clearSelectionBtn.addEventListener("click", () => {
  state.selectedItemIds = [];
  renderList(state.items);
  renderPagination();
});
elements.deleteSelectedBtn.addEventListener("click", async () => {
  if (!state.selectedItemIds.length) {
    showToast("先选择要删除的问答");
    return;
  }
  const confirmed = await confirmAction(`确认批量删除已选中的 ${state.selectedItemIds.length} 条问答？`, "批量删除");
  if (!confirmed) {
    return;
  }
  try {
    const response = await request("/api/qa/batch-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: state.selectedItemIds }),
    });
    const data = await response.json();
    state.selectedItemIds = [];
    await refresh();
    showToast(`已删除 ${data.deleted} 条`);
  } catch (error) {
    showToast(error.message);
  }
});
elements.deleteFilteredBtn.addEventListener("click", async () => {
  const keyword = elements.searchInput.value.trim();
  const tag = state.activeTagFilters.join(",");
  const confirmed = await confirmAction(`确认删除当前搜索结果中的 ${state.total} 条问答？`, "删除搜索结果");
  if (!confirmed) {
    return;
  }
  try {
    const response = await request("/api/qa/batch-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keyword, tag }),
    });
    const data = await response.json();
    state.selectedItemIds = [];
    await refresh();
    showToast(`已删除 ${data.deleted} 条`);
  } catch (error) {
    showToast(error.message);
  }
});

elements.exportBtn.addEventListener("click", () => {
  window.open("/api/export", "_blank");
});

elements.templateBtn.addEventListener("click", () => {
  window.open("/api/export-template", "_blank");
});

elements.importInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) {
    return;
  }
  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await request("/api/import", { method: "POST", body: formData });
    const data = await response.json();
    elements.importInput.value = "";
    await refresh();
    openImportModal(data);
    showToast(`导入完成：新增 ${data.inserted}，更新 ${data.updated}`);
  } catch (error) {
    showToast(error.message);
  }
});

elements.confirmClose.addEventListener("click", () => closeConfirmModal(false));
elements.confirmCancel.addEventListener("click", () => closeConfirmModal(false));
elements.confirmOk.addEventListener("click", () => closeConfirmModal(true));
elements.importModalClose.addEventListener("click", closeImportModal);
elements.importModalOk.addEventListener("click", closeImportModal);
elements.mediaPreviewClose.addEventListener("click", closeMediaPreview);
document.querySelectorAll(".collapse-btn").forEach((button) => {
  const section =
    document.querySelector(button.dataset.collapseTarget) ||
    button.closest(".collapsible-section");
  if (!section) {
    return;
  }
  syncCollapsibleSection(section, button);
  button.addEventListener("click", (event) => {
    event.preventDefault();
    const collapsed = section.dataset.collapsed === "true";
    section.dataset.collapsed = collapsed ? "false" : "true";
    syncCollapsibleSection(section, button);
  });
});
elements.tagContextEdit.addEventListener("click", () => {
  if (activeContextTag) {
    openTagModal("edit", activeContextTag);
  }
  closeTagContextMenu();
});
elements.tagContextDelete.addEventListener("click", async () => {
  const tag = activeContextTag;
  closeTagContextMenu();
  if (!tag) {
    return;
  }
  try {
    await deleteTagWithGuard(tag);
  } catch (error) {
    showToast(error.message);
  }
});

refresh().catch((error) => showToast(error.message));
renderQaMediaPreview();
