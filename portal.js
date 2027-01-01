(() => {
  // ============================================
  // CONFIGURATION
  // ============================================
  const SUPABASE_URL = "https://jeaxzurnvuyzuernqovj.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_WfNTASFUCg9jXx4wXkJwug_lvU0Uh1U";
  const DRAFT_KEY_PREFIX = "tr-ranking-draft-";
  const RANKING_ID = "tr-wur-2028";
  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
  const ALLOWED_EXTENSIONS = new Set([".csv", ".xlsx", ".xls"]);

  const FIELD_GROUPS = {
    facultyStudents: [
      "totalFaculty",
      "totalStudents",
      "facultyStudentRatio",
      "phdFaculty"
    ],
    researchCitations: [
      "researchPapers",
      "citationsPerPaper",
      "hIndex",
      "researchIncome"
    ],
    internationalization: [
      "internationalFaculty",
      "internationalStudents",
      "exchangePrograms",
      "internationalPartnerships"
    ]
  };

  let supabase = null;
  let currentUser = null;
  let userId = "guest-demo-user";

  if (window.supabase && typeof window.supabase.createClient === "function") {
    try {
      supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } catch (error) {
      console.error("Supabase initialization failed:", error);
    }
  }

  function getDraftKey() {
    return `${DRAFT_KEY_PREFIX}${userId}-${RANKING_ID}`;
  }

  // ============================================
  // DOM ELEMENTS
  // ============================================
  const userNameEl = document.getElementById("userName");
  const userEmailEl = document.getElementById("userEmail");
  const avatarEl = document.querySelector(".user-avatar");
  const signOutBtn = document.getElementById("signOutBtn");
  const startSubmissionBtn = document.getElementById("startSubmissionBtn");
  const guidelinesBtn = document.getElementById("guidelinesBtn");
  const rankingCard = document.getElementById("rankingCard");
  const submissionForm = document.getElementById("submissionForm");
  const guidelinesModal = document.getElementById("guidelinesModal");
  const closeGuidelinesBtn = document.getElementById("closeGuidelinesBtn");
  const saveDraftBtn = document.getElementById("saveDraftBtn");
  const submitBtn = document.getElementById("submitBtn");
  const progressFill = document.getElementById("progressFill");
  const progressText = document.getElementById("progressText");
  const uploadDropzone = document.getElementById("uploadDropzone");
  const fileInput = document.getElementById("fileInput");
  const uploadList = document.getElementById("uploadList");
  const portalStatus = document.getElementById("portalStatus");
  const formInputs = submissionForm
    ? Array.from(submissionForm.querySelectorAll(".form-group input"))
    : [];

  // ============================================
  // HELPERS
  // ============================================
  function showStatus(text, isError = false) {
    if (!portalStatus) return;
    portalStatus.textContent = text;
    portalStatus.className = `status-msg show ${isError ? "err" : "ok"}`;
  }

  function clearStatus() {
    if (!portalStatus) return;
    portalStatus.textContent = "";
    portalStatus.className = "status-msg";
  }

  function debounce(func, wait) {
    let timeout;
    return (...args) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => func(...args), wait);
    };
  }

  function getFileExtension(filename) {
    const idx = filename.lastIndexOf(".");
    return idx === -1 ? "" : filename.slice(idx).toLowerCase();
  }

  async function resolveUser() {
    if (!supabase) return "guest-demo-user";
    try {
      const {
        data: { session }
      } = await supabase.auth.getSession();
      if (session?.user) {
        currentUser = session.user;
        return session.user.id;
      }
    } catch (error) {
      console.error("Error getting session:", error);
    }
    return "guest-demo-user";
  }

  // ============================================
  // INITIALIZATION
  // ============================================
  async function init() {
    userId = await resolveUser();

    if (currentUser?.email) {
      const localPart = currentUser.email.split("@")[0];
      const initials = localPart
        .split(".")
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase())
        .join("")
        .slice(0, 2);
      if (userNameEl) userNameEl.textContent = localPart;
      if (userEmailEl) userEmailEl.textContent = currentUser.email;
      if (avatarEl) avatarEl.textContent = initials || "GU";
    } else {
      if (userNameEl) userNameEl.textContent = "Guest User";
      if (userEmailEl) userEmailEl.textContent = "guest@demo.local";
      if (avatarEl) avatarEl.textContent = "GU";
    }

    loadDraft();
    updateProgress();
    setupEventListeners();
  }

  // ============================================
  // MODAL CONTROLS
  // ============================================
  function openGuidelines() {
    if (!guidelinesModal) return;
    guidelinesModal.classList.remove("hidden");
    if (closeGuidelinesBtn) closeGuidelinesBtn.focus();
  }

  function closeGuidelines() {
    if (!guidelinesModal) return;
    guidelinesModal.classList.add("hidden");
    if (guidelinesBtn) guidelinesBtn.focus();
  }

  // ============================================
  // EVENT LISTENERS
  // ============================================
  function setupEventListeners() {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    if (startSubmissionBtn) {
      startSubmissionBtn.addEventListener("click", () => {
        if (rankingCard) rankingCard.classList.add("hidden");
        if (submissionForm) submissionForm.classList.remove("hidden");
      });
    }

    if (guidelinesBtn) {
      guidelinesBtn.addEventListener("click", openGuidelines);
    }

    if (closeGuidelinesBtn) {
      closeGuidelinesBtn.addEventListener("click", closeGuidelines);
    }

    if (guidelinesModal) {
      guidelinesModal.addEventListener("click", (e) => {
        if (e.target === guidelinesModal) closeGuidelines();
      });
    }

    document.addEventListener("keydown", (e) => {
      if (
        e.key === "Escape" &&
        guidelinesModal &&
        !guidelinesModal.classList.contains("hidden")
      ) {
        closeGuidelines();
      }
    });

    if (saveDraftBtn) {
      saveDraftBtn.addEventListener("click", () => saveDraft(true));
    }

    if (submitBtn) {
      submitBtn.addEventListener("click", handleSubmit);
    }

    if (signOutBtn) {
      signOutBtn.addEventListener("click", handleSignOut);
    }

    const onInputChange = debounce(updateProgress, 200);
    formInputs.forEach((input) => {
      input.addEventListener("input", onInputChange);
    });

    if (uploadDropzone && fileInput) {
      uploadDropzone.addEventListener("click", () => fileInput.click());
      uploadDropzone.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          fileInput.click();
        }
      });
      uploadDropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        uploadDropzone.classList.add("dragover");
      });
      uploadDropzone.addEventListener("dragleave", () => {
        uploadDropzone.classList.remove("dragover");
      });
      uploadDropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        uploadDropzone.classList.remove("dragover");
        handleFiles(e.dataTransfer.files);
      });
      fileInput.addEventListener("change", (e) => {
        handleFiles(e.target.files);
        fileInput.value = "";
      });
    }
  }

  // ============================================
  // TAB SWITCHING
  // ============================================
  function switchTab(tabId) {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === tabId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `panel-${tabId}`);
    });
  }

  // ============================================
  // DRAFT MANAGEMENT
  // ============================================
  function collectFormData() {
    const formData = {};
    Object.entries(FIELD_GROUPS).forEach(([group, ids]) => {
      formData[group] = {};
      ids.forEach((id) => {
        const el = document.getElementById(id);
        formData[group][id] = el ? el.value : "";
      });
    });

    formData.uploadedFiles = Array.from(
      document.querySelectorAll(".upload-item-name")
    ).map((item) => item.textContent);

    return formData;
  }

  function populateFormData(formData) {
    Object.entries(FIELD_GROUPS).forEach(([group, ids]) => {
      const groupData = formData[group];
      if (!groupData) return;
      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = groupData[id] || "";
      });
    });
  }

  function saveDraft(showFeedback = false) {
    try {
      localStorage.setItem(getDraftKey(), JSON.stringify(collectFormData()));
    } catch (error) {
      showStatus("Unable to save draft. Please allow browser storage.", true);
      return false;
    }

    if (showFeedback && saveDraftBtn) {
      const originalText = saveDraftBtn.textContent;
      saveDraftBtn.textContent = "Saved!";
      saveDraftBtn.disabled = true;
      showStatus("Draft saved locally.");
      setTimeout(() => {
        saveDraftBtn.textContent = originalText;
        saveDraftBtn.disabled = false;
      }, 2000);
    }
    return true;
  }

  function loadDraft() {
    try {
      const savedDraft = localStorage.getItem(getDraftKey());
      if (!savedDraft) return;
      populateFormData(JSON.parse(savedDraft));
    } catch (error) {
      console.error("Error loading draft:", error);
    }
  }

  // ============================================
  // PROGRESS TRACKING
  // ============================================
  function updateProgress() {
    const total = formInputs.length;
    const filled = formInputs.filter((input) => input.value.trim() !== "").length;
    const percentage = total > 0 ? Math.round((filled / total) * 100) : 0;

    if (progressFill) progressFill.style.width = `${percentage}%`;
    if (progressText) progressText.textContent = `${percentage}% Complete`;
  }

  // ============================================
  // FILE UPLOAD
  // ============================================
  function handleFiles(files) {
    clearStatus();
    const errors = [];

    Array.from(files).forEach((file) => {
      const ext = getFileExtension(file.name);
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        errors.push(`"${file.name}" is not a supported format (CSV, XLSX, or XLS).`);
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        errors.push(`"${file.name}" exceeds the 10 MB limit.`);
        return;
      }
      addFileToList(file);
    });

    if (errors.length > 0) {
      showStatus(errors.join(" "), true);
    }
  }

  function addFileToList(file) {
    if (!uploadList) return;

    const item = document.createElement("div");
    item.className = "upload-item";

    const nameSpan = document.createElement("span");
    nameSpan.className = "upload-item-name";
    nameSpan.textContent = file.name;

    const removeBtn = document.createElement("button");
    removeBtn.className = "upload-item-remove";
    removeBtn.type = "button";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => item.remove());

    item.appendChild(nameSpan);
    item.appendChild(removeBtn);
    uploadList.appendChild(item);
  }

  // ============================================
  // FORM SUBMISSION
  // ============================================
  async function handleSubmit() {
    const formData = collectFormData();
    const hasData = Object.keys(FIELD_GROUPS).some((group) =>
      Object.values(formData[group]).some((value) => String(value).trim() !== "")
    );

    if (!hasData) {
      showStatus("Please fill in at least one metric before submitting.", true);
      return;
    }

    if (saveDraft(false)) {
      showStatus(
        "Submission saved locally as a draft. Live backend submission is not yet connected."
      );
    }
  }

  // ============================================
  // SIGN OUT
  // ============================================
  async function handleSignOut() {
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch (error) {
        console.error("Sign out error:", error);
      }
    }

    try {
      localStorage.removeItem(getDraftKey());
    } catch (error) {
      console.error("Error clearing draft:", error);
    }

    window.location.href = "index.html";
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
