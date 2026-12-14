import {
  onValue,
  push,
  set,
  update,
  remove,
  ref,
} from "firebase/database";
import { database, studentsRef, isFirebaseConfigured } from "./firebase-config.js";

// ============================================================================
// Application State
// ============================================================================
const DEFAULT_DEPARTMENTS = [
  "Computer Science",
  "Data Science",
  "Electrical Engineering",
  "Mechanical Engineering",
  "Mathematics",
  "Business Administration",
  "Economics",
  "Biology",
];

const CUSTOM_DEPARTMENTS_STORAGE_KEY = "sms_custom_departments";

const state = {
  students: [],
  customDepartments: loadStoredCustomDepartments(),
  activeView: "directory",
  searchQuery: "",
  departmentFilter: "all",
  statusFilter: "all",
  sortBy: "newest",
  isLoading: true,
  isSaving: false,
  isDeleting: false,
  connectionStatus: "checking", // "checking" | "connected" | "unconfigured" | "error"
  connectionError: null,
  deleteTargetKey: null,
  touchedFields: new Set(),
};

// ============================================================================
// DOM References
// ============================================================================
const dom = {
  sidebar: document.getElementById("sidebar"),
  sidebarBackdrop: document.getElementById("sidebarBackdrop"),
  openSidebarBtn: document.getElementById("openSidebarBtn"),
  closeSidebarBtn: document.getElementById("closeSidebarBtn"),
  navItems: document.querySelectorAll("[data-nav]"),
  pageBreadcrumb: document.getElementById("pageBreadcrumb"),
  views: {
    directory: document.getElementById("view-directory"),
    departments: document.getElementById("view-departments"),
  },

  // KPIs
  statTotal: document.getElementById("statTotal"),
  statActive: document.getElementById("statActive"),
  statGraduated: document.getElementById("statGraduated"),
  statDepartments: document.getElementById("statDepartments"),

  // Filters & Toolbar
  searchInput: document.getElementById("searchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  departmentFilter: document.getElementById("departmentFilter"),
  statusFilterButtons: document.querySelectorAll("[data-status-filter]"),
  sortSelect: document.getElementById("sortSelect"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),

  // Table & States
  tableCountLabel: document.getElementById("tableCountLabel"),
  tableLoadingState: document.getElementById("tableLoadingState"),
  tableEmptyState: document.getElementById("tableEmptyState"),
  emptyStateTitle: document.getElementById("emptyStateTitle"),
  emptyStateDesc: document.getElementById("emptyStateDesc"),
  emptyPrimaryActionBtn: document.getElementById("emptyPrimaryActionBtn"),
  emptyResetFiltersBtn: document.getElementById("emptyResetFiltersBtn"),
  tableContainer: document.getElementById("tableContainer"),
  studentsTableBody: document.getElementById("studentsTableBody"),

  // Departments View & Add Department Modal
  openAddDepartmentBtn: document.getElementById("openAddDepartmentBtn"),
  departmentsEmptyState: document.getElementById("departmentsEmptyState"),
  departmentsTableWrap: document.getElementById("departmentsTableWrap"),
  departmentsTableBody: document.getElementById("departmentsTableBody"),
  departmentModal: document.getElementById("departmentModal"),
  closeDepartmentModalBtn: document.getElementById("closeDepartmentModalBtn"),
  cancelDepartmentModalBtn: document.getElementById("cancelDepartmentModalBtn"),
  departmentForm: document.getElementById("departmentForm"),
  newDepartmentNameInput: document.getElementById("newDepartmentNameInput"),
  errorNewDepartmentName: document.getElementById("error-newDepartmentName"),
  saveDepartmentBtn: document.getElementById("saveDepartmentBtn"),

  // Add/Edit Modal
  openAddModalBtn: document.getElementById("openAddModalBtn"),
  studentModal: document.getElementById("studentModal"),
  studentModalTitle: document.getElementById("studentModalTitle"),
  studentModalSubtitle: document.getElementById("studentModalSubtitle"),
  closeStudentModalBtn: document.getElementById("closeStudentModalBtn"),
  cancelStudentModalBtn: document.getElementById("cancelStudentModalBtn"),
  studentForm: document.getElementById("studentForm"),
  editStudentKey: document.getElementById("editStudentKey"),
  saveStudentBtn: document.getElementById("saveStudentBtn"),
  saveSpinner: document.getElementById("saveSpinner"),
  saveStudentBtnText: document.getElementById("saveStudentBtnText"),
  inlineNewDeptRow: document.getElementById("inlineNewDeptRow"),
  inlineNewDeptInput: document.getElementById("inlineNewDeptInput"),
  saveInlineDeptBtn: document.getElementById("saveInlineDeptBtn"),
  cancelInlineDeptBtn: document.getElementById("cancelInlineDeptBtn"),

  fields: {
    studentId: document.getElementById("studentIdInput"),
    fullName: document.getElementById("fullNameInput"),
    email: document.getElementById("emailInput"),
    phone: document.getElementById("phoneInput"),
    department: document.getElementById("departmentInput"),
    year: document.getElementById("yearInput"),
    enrollmentDate: document.getElementById("enrollmentDateInput"),
    status: document.getElementById("statusInput"),
  },

  // Delete Modal
  deleteModal: document.getElementById("deleteModal"),
  closeDeleteModalBtn: document.getElementById("closeDeleteModalBtn"),
  cancelDeleteBtn: document.getElementById("cancelDeleteBtn"),
  confirmDeleteBtn: document.getElementById("confirmDeleteBtn"),
  deleteSpinner: document.getElementById("deleteSpinner"),
  confirmDeleteBtnText: document.getElementById("confirmDeleteBtnText"),
  deleteTargetName: document.getElementById("deleteTargetName"),
  deleteTargetMeta: document.getElementById("deleteTargetMeta"),

  // Toasts
  toastRegion: document.getElementById("toastRegion"),
};

// ============================================================================
// Initialization & Real-Time Firebase Synchronization
// ============================================================================
function init() {
  bindEvents();
  renderDepartmentSelectOptions();
  switchView("directory");

  if (!isFirebaseConfigured || !studentsRef) {
    state.isLoading = false;
    state.connectionStatus = "unconfigured";
    renderAll();
    return;
  }

  subscribeToStudents();
  subscribeToDepartments();
}

/**
 * Attaches a real-time listener to the "students" node via onValue().
 */
function subscribeToStudents() {
  state.isLoading = true;
  state.connectionStatus = "checking";
  renderAll();

  onValue(
    studentsRef,
    (snapshot) => {
      const rawData = snapshot.val();
      const parsed = [];

      if (rawData && typeof rawData === "object") {
        Object.entries(rawData).forEach(([firebaseKey, record]) => {
          if (record && typeof record === "object") {
            parsed.push({
              key: firebaseKey,
              studentId: String(record.studentId || ""),
              fullName: String(record.fullName || ""),
              email: String(record.email || ""),
              phone: String(record.phone || ""),
              department: String(record.department || ""),
              year: String(record.year || ""),
              enrollmentDate: String(record.enrollmentDate || ""),
              status: String(record.status || "Active"),
              createdAt: Number(record.createdAt || 0),
              updatedAt: Number(record.updatedAt || 0),
            });
          }
        });
      }

      state.students = parsed;
      state.isLoading = false;
      state.connectionStatus = "connected";
      state.connectionError = null;
      renderAll();
    },
    (error) => {
      state.isLoading = false;
      state.connectionStatus = "error";
      state.connectionError = error?.message || "Unable to read from Firebase Realtime Database.";
      renderAll();
      showToast("error", "Database Sync Error", state.connectionError);
    }
  );
}

/**
 * Syncs custom departments stored under the "departments" node in Firebase RTDB.
 */
function subscribeToDepartments() {
  if (!database) return;
  const departmentsRef = ref(database, "departments");
  onValue(departmentsRef, (snapshot) => {
    const rawData = snapshot.val();
    const list = [];
    if (rawData && typeof rawData === "object") {
      Object.values(rawData).forEach((entry) => {
        const name = typeof entry === "string" ? entry : entry?.name;
        if (name && typeof name === "string") {
          list.push(name.trim());
        }
      });
    }
    state.customDepartments = list.filter(Boolean);
    saveStoredCustomDepartments(state.customDepartments);
    renderDepartmentSelectOptions(dom.fields.department.value);
    populateDepartmentFilterOptions();
    if (state.activeView === "departments") {
      renderDepartmentsView();
    }
  });
}

// ============================================================================
// Event Binding
// ============================================================================
function bindEvents() {
  // Mobile Sidebar Drawer
  dom.openSidebarBtn.addEventListener("click", () => toggleMobileSidebar(true));
  dom.closeSidebarBtn.addEventListener("click", () => toggleMobileSidebar(false));
  dom.sidebarBackdrop.addEventListener("click", () => toggleMobileSidebar(false));

  // Navigation
  dom.navItems.forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      const targetView = btn.getAttribute("data-nav");
      if (targetView) {
        switchView(targetView);
        toggleMobileSidebar(false);
      }
    });
  });


  // Search & Filters
  dom.searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value.trim();
    dom.clearSearchBtn.hidden = state.searchQuery.length === 0;
    renderTable();
  });

  dom.clearSearchBtn.addEventListener("click", () => {
    state.searchQuery = "";
    dom.searchInput.value = "";
    dom.clearSearchBtn.hidden = true;
    dom.searchInput.focus();
    renderTable();
  });

  dom.departmentFilter.addEventListener("change", (e) => {
    state.departmentFilter = e.target.value;
    renderTable();
  });

  dom.statusFilterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.statusFilter = btn.getAttribute("data-status-filter") || "all";
      dom.statusFilterButtons.forEach((b) => {
        b.classList.toggle("is-active", b === btn);
      });
      renderTable();
    });
  });

  dom.sortSelect.addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    renderTable();
  });

  dom.exportCsvBtn.addEventListener("click", exportFilteredStudentsCsv);

  // Empty State Buttons
  dom.emptyPrimaryActionBtn.addEventListener("click", openAddStudentModal);

  dom.emptyResetFiltersBtn.addEventListener("click", resetFilters);

  // Add / Edit Student Modal
  dom.openAddModalBtn.addEventListener("click", openAddStudentModal);
  dom.closeStudentModalBtn.addEventListener("click", closeStudentModal);
  dom.cancelStudentModalBtn.addEventListener("click", closeStudentModal);
  dom.studentModal.addEventListener("click", (e) => {
    if (e.target === dom.studentModal && !state.isSaving) {
      closeStudentModal();
    }
  });

  // Inline Add Department inside Student Modal
  dom.fields.department.addEventListener("change", () => {
    if (dom.fields.department.value === "__add_new__") {
      dom.inlineNewDeptRow.hidden = false;
      dom.inlineNewDeptInput.value = "";
      setFieldError("department", "");
      dom.inlineNewDeptInput.focus();
    } else {
      dom.inlineNewDeptRow.hidden = true;
    }
  });

  dom.saveInlineDeptBtn.addEventListener("click", handleSaveInlineDepartment);
  dom.cancelInlineDeptBtn.addEventListener("click", () => {
    dom.inlineNewDeptRow.hidden = true;
    dom.inlineNewDeptInput.value = "";
    dom.fields.department.value = "";
    setFieldError("department", "");
  });
  dom.inlineNewDeptInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSaveInlineDepartment();
    }
  });

  // Add Department Modal (Departments View)
  dom.openAddDepartmentBtn.addEventListener("click", openAddDepartmentModal);
  dom.closeDepartmentModalBtn.addEventListener("click", closeAddDepartmentModal);
  dom.cancelDepartmentModalBtn.addEventListener("click", closeAddDepartmentModal);
  dom.departmentModal.addEventListener("click", (e) => {
    if (e.target === dom.departmentModal) {
      closeAddDepartmentModal();
    }
  });
  dom.departmentForm.addEventListener("submit", handleDepartmentModalSubmit);

  // Live Form Field Validation
  Object.entries(dom.fields).forEach(([fieldName, inputEl]) => {
    inputEl.addEventListener("blur", () => {
      if (fieldName === "department" && inputEl.value === "__add_new__") return;
      state.touchedFields.add(fieldName);
      validateField(fieldName);
    });
    inputEl.addEventListener("input", () => {
      if (state.touchedFields.has(fieldName)) {
        validateField(fieldName);
      }
    });
    inputEl.addEventListener("change", () => {
      if (fieldName === "department" && inputEl.value === "__add_new__") return;
      if (state.touchedFields.has(fieldName)) {
        validateField(fieldName);
      }
    });
  });

  dom.studentForm.addEventListener("submit", handleStudentFormSubmit);

  // Delete Confirmation Modal
  dom.closeDeleteModalBtn.addEventListener("click", closeDeleteModal);
  dom.cancelDeleteBtn.addEventListener("click", closeDeleteModal);
  dom.deleteModal.addEventListener("click", (e) => {
    if (e.target === dom.deleteModal && !state.isDeleting) {
      closeDeleteModal();
    }
  });
  dom.confirmDeleteBtn.addEventListener("click", handleConfirmDelete);

  // Global Keyboard Shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!dom.departmentModal.hidden) {
        closeAddDepartmentModal();
      } else if (!dom.studentModal.hidden && !state.isSaving) {
        closeStudentModal();
      } else if (!dom.deleteModal.hidden && !state.isDeleting) {
        closeDeleteModal();
      } else if (dom.sidebar.classList.contains("is-open")) {
        toggleMobileSidebar(false);
      }
    }
  });
}

// ============================================================================
// Navigation & Layout Helpers
// ============================================================================
function toggleMobileSidebar(isOpen) {
  dom.sidebar.classList.toggle("is-open", isOpen);
  dom.sidebarBackdrop.hidden = !isOpen;
}

function switchView(viewName) {
  state.activeView = viewName;

  Object.entries(dom.views).forEach(([name, section]) => {
    section.hidden = name !== viewName;
  });

  dom.navItems.forEach((item) => {
    if (!item.classList.contains("nav-item")) return;
    const isMatch = item.getAttribute("data-nav") === viewName;
    item.classList.toggle("is-active", isMatch);
    if (isMatch) {
      item.setAttribute("aria-current", "page");
    } else {
      item.removeAttribute("aria-current");
    }
  });

  const breadcrumbLabels = {
    directory: "Student Directory",
    departments: "Departments",
  };
  dom.pageBreadcrumb.textContent = breadcrumbLabels[viewName] || "Student Directory";

  if (viewName === "departments") {
    renderDepartmentsView();
  }
}

function resetFilters() {
  state.searchQuery = "";
  state.departmentFilter = "all";
  state.statusFilter = "all";
  dom.searchInput.value = "";
  dom.clearSearchBtn.hidden = true;
  dom.departmentFilter.value = "all";
  dom.statusFilterButtons.forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-status-filter") === "all");
  });
  renderTable();
}

// ============================================================================
// Rendering Functions
// ============================================================================
function renderAll() {
  renderStats();
  populateDepartmentFilterOptions();
  renderDepartmentSelectOptions(dom.fields.department.value);
  renderTable();
  if (state.activeView === "departments") {
    renderDepartmentsView();
  }
}

function renderStats() {
  const total = state.students.length;
  const activeCount = state.students.filter((s) => s.status === "Active").length;
  const graduatedCount = state.students.filter((s) => s.status === "Graduated").length;
  const departments = new Set(state.students.map((s) => s.department).filter(Boolean));

  dom.statTotal.textContent = String(total);
  dom.statActive.textContent = String(activeCount);
  dom.statGraduated.textContent = String(graduatedCount);
  dom.statDepartments.textContent = String(departments.size);
}

function getAllDepartments() {
  const seen = new Map();
  [
    ...DEFAULT_DEPARTMENTS,
    ...state.customDepartments,
    ...state.students.map((s) => s.department),
  ].forEach((dept) => {
    const trimmed = String(dept || "").trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  });
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

function renderDepartmentSelectOptions(selectedValue = "") {
  const select = dom.fields.department;
  const departments = getAllDepartments();

  select.replaceChildren();

  const placeholderOpt = document.createElement("option");
  placeholderOpt.value = "";
  placeholderOpt.textContent = "Select department";
  select.appendChild(placeholderOpt);

  departments.forEach((dept) => {
    const opt = document.createElement("option");
    opt.value = dept;
    opt.textContent = dept;
    select.appendChild(opt);
  });

  const addNewOpt = document.createElement("option");
  addNewOpt.value = "__add_new__";
  addNewOpt.textContent = "+ Add New Department...";
  select.appendChild(addNewOpt);

  if (selectedValue && selectedValue !== "__add_new__") {
    const match = departments.find(
      (d) => d.toLowerCase() === selectedValue.toLowerCase()
    );
    select.value = match || "";
  } else if (selectedValue === "__add_new__") {
    select.value = "__add_new__";
  } else {
    select.value = "";
  }
}

function populateDepartmentFilterOptions() {
  const current = state.departmentFilter;
  const departments = getAllDepartments();

  dom.departmentFilter.replaceChildren();
  const allOpt = document.createElement("option");
  allOpt.value = "all";
  allOpt.textContent = "All Departments";
  dom.departmentFilter.appendChild(allOpt);

  departments.forEach((dept) => {
    const opt = document.createElement("option");
    opt.value = dept;
    opt.textContent = dept;
    dom.departmentFilter.appendChild(opt);
  });

  dom.departmentFilter.value = departments.includes(current) ? current : "all";
  state.departmentFilter = dom.departmentFilter.value;
}

function getFilteredAndSortedStudents() {
  const query = state.searchQuery.toLowerCase();

  const filtered = state.students.filter((student) => {
    const matchesQuery =
      !query ||
      student.fullName.toLowerCase().includes(query) ||
      student.email.toLowerCase().includes(query) ||
      student.studentId.toLowerCase().includes(query);

    const matchesDepartment =
      state.departmentFilter === "all" || student.department === state.departmentFilter;

    const matchesStatus =
      state.statusFilter === "all" || student.status === state.statusFilter;

    return matchesQuery && matchesDepartment && matchesStatus;
  });

  filtered.sort((a, b) => {
    switch (state.sortBy) {
      case "name-asc":
        return a.fullName.localeCompare(b.fullName);
      case "name-desc":
        return b.fullName.localeCompare(a.fullName);
      case "id-asc":
        return a.studentId.localeCompare(b.studentId);
      case "newest":
      default:
        return (b.createdAt || 0) - (a.createdAt || 0);
    }
  });

  return filtered;
}

function renderTable() {
  if (state.isLoading) {
    dom.tableLoadingState.hidden = false;
    dom.tableEmptyState.hidden = true;
    dom.tableContainer.hidden = true;
    dom.tableCountLabel.textContent = "Loading student records...";
    return;
  }

  dom.tableLoadingState.hidden = true;

  const filtered = getFilteredAndSortedStudents();
  const totalCount = state.students.length;
  const shownCount = filtered.length;

  dom.tableCountLabel.textContent =
    shownCount === totalCount
      ? `Showing ${shownCount} ${shownCount === 1 ? "student" : "students"}`
      : `Showing ${shownCount} of ${totalCount} students`;

  if (shownCount === 0) {
    dom.tableContainer.hidden = true;
    dom.tableEmptyState.hidden = false;

    const hasActiveFilter =
      state.searchQuery !== "" ||
      state.departmentFilter !== "all" ||
      state.statusFilter !== "all";

    if (hasActiveFilter && totalCount > 0) {
      dom.emptyStateTitle.textContent = "No matching students";
      dom.emptyStateDesc.textContent =
        "No student records match your current search query or filter selections.";
      dom.emptyPrimaryActionBtn.hidden = true;
      dom.emptyResetFiltersBtn.hidden = false;
    } else {
      dom.emptyStateTitle.textContent = "No student records yet";
      dom.emptyStateDesc.textContent =
        "Add your first student record to start tracking enrollment in real time.";
      dom.emptyPrimaryActionBtn.textContent = "Add First Student";
      dom.emptyPrimaryActionBtn.hidden = false;
      dom.emptyResetFiltersBtn.hidden = true;
    }
    return;
  }

  dom.tableEmptyState.hidden = true;
  dom.tableContainer.hidden = false;
  dom.studentsTableBody.replaceChildren();

  filtered.forEach((student) => {
    const tr = createStudentRowElement(student);
    dom.studentsTableBody.appendChild(tr);
  });
}

function createStudentRowElement(student) {
  const tr = document.createElement("tr");

  // 1. Student ID
  const tdId = document.createElement("td");
  tdId.className = "tabular-nums";
  tdId.setAttribute("data-label", "Student ID");
  tdId.textContent = student.studentId;
  tr.appendChild(tdId);

  // 2. Identity (Initials + Name + Phone)
  const tdName = document.createElement("td");
  tdName.className = "cell-identity";
  const identityWrap = document.createElement("div");
  identityWrap.className = "student-identity";

  const avatar = document.createElement("span");
  avatar.className = "student-initials";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = getInitials(student.fullName);

  const nameBlock = document.createElement("div");
  const nameEl = document.createElement("div");
  nameEl.className = "student-name";
  nameEl.textContent = student.fullName;
  nameBlock.appendChild(nameEl);

  if (student.phone) {
    const phoneEl = document.createElement("div");
    phoneEl.className = "student-phone tabular-nums";
    phoneEl.textContent = student.phone;
    nameBlock.appendChild(phoneEl);
  }

  identityWrap.appendChild(avatar);
  identityWrap.appendChild(nameBlock);
  tdName.appendChild(identityWrap);
  tr.appendChild(tdName);

  // 3. Email
  const tdEmail = document.createElement("td");
  tdEmail.className = "student-email";
  tdEmail.setAttribute("data-label", "Email");
  tdEmail.textContent = student.email;
  tr.appendChild(tdEmail);

  // 4. Department
  const tdDept = document.createElement("td");
  tdDept.setAttribute("data-label", "Department");
  tdDept.textContent = student.department;
  tr.appendChild(tdDept);

  // 5. Academic Year
  const tdYear = document.createElement("td");
  tdYear.setAttribute("data-label", "Year");
  tdYear.textContent = student.year;
  tr.appendChild(tdYear);

  // 6. Status
  const tdStatus = document.createElement("td");
  tdStatus.setAttribute("data-label", "Status");
  const statusSpan = document.createElement("span");
  const statusClass =
    student.status === "Active"
      ? "status-active"
      : student.status === "On Leave"
      ? "status-leave"
      : "status-graduated";
  statusSpan.className = `status-text ${statusClass}`;

  const marker = document.createElement("span");
  marker.className = "status-marker";
  marker.setAttribute("aria-hidden", "true");

  const statusLabel = document.createElement("span");
  statusLabel.textContent = student.status;

  statusSpan.appendChild(marker);
  statusSpan.appendChild(statusLabel);
  tdStatus.appendChild(statusSpan);
  tr.appendChild(tdStatus);

  // 8. Actions
  const tdActions = document.createElement("td");
  tdActions.className = "text-right cell-actions";
  const actionsWrap = document.createElement("div");
  actionsWrap.className = "row-actions";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "action-btn";
  editBtn.textContent = "Edit";
  editBtn.setAttribute("aria-label", `Edit ${student.fullName}`);
  editBtn.addEventListener("click", () => openEditStudentModal(student));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "action-btn action-btn-danger";
  deleteBtn.textContent = "Delete";
  deleteBtn.setAttribute("aria-label", `Delete ${student.fullName}`);
  deleteBtn.addEventListener("click", () => openDeleteModal(student));

  actionsWrap.appendChild(editBtn);
  actionsWrap.appendChild(deleteBtn);
  tdActions.appendChild(actionsWrap);
  tr.appendChild(tdActions);

  return tr;
}

function renderDepartmentsView() {
  const grouped = new Map();

  getAllDepartments().forEach((deptName) => {
    grouped.set(deptName, {
      name: deptName,
      total: 0,
      active: 0,
      onLeave: 0,
      graduated: 0,
    });
  });

  state.students.forEach((student) => {
    const dept = student.department || "Unassigned";
    if (!grouped.has(dept)) {
      grouped.set(dept, {
        name: dept,
        total: 0,
        active: 0,
        onLeave: 0,
        graduated: 0,
      });
    }
    const entry = grouped.get(dept);
    entry.total += 1;
    if (student.status === "Active") entry.active += 1;
    else if (student.status === "On Leave") entry.onLeave += 1;
    else if (student.status === "Graduated") entry.graduated += 1;
  });

  if (grouped.size === 0) {
    dom.departmentsEmptyState.hidden = false;
    dom.departmentsTableWrap.hidden = true;
    return;
  }

  dom.departmentsEmptyState.hidden = true;
  dom.departmentsTableWrap.hidden = false;

  const sortedDepts = Array.from(grouped.values()).sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name)
  );
  dom.departmentsTableBody.replaceChildren();

  sortedDepts.forEach((dept) => {
    const tr = document.createElement("tr");

    const tdName = document.createElement("td");
    tdName.style.fontWeight = "600";
    tdName.textContent = dept.name;
    tr.appendChild(tdName);

    const tdTotal = document.createElement("td");
    tdTotal.className = "text-right tabular-nums";
    tdTotal.textContent = String(dept.total);
    tr.appendChild(tdTotal);

    const tdActive = document.createElement("td");
    tdActive.className = "text-right tabular-nums";
    tdActive.textContent = String(dept.active);
    tr.appendChild(tdActive);

    const tdLeave = document.createElement("td");
    tdLeave.className = "text-right tabular-nums";
    tdLeave.textContent = String(dept.onLeave);
    tr.appendChild(tdLeave);

    const tdGrad = document.createElement("td");
    tdGrad.className = "text-right tabular-nums";
    tdGrad.textContent = String(dept.graduated);
    tr.appendChild(tdGrad);

    const tdAct = document.createElement("td");
    tdAct.className = "text-right";
    const filterBtn = document.createElement("button");
    filterBtn.type = "button";
    filterBtn.className = "action-btn";
    filterBtn.textContent = "Filter Roster";
    filterBtn.addEventListener("click", () => {
      state.departmentFilter = dept.name;
      dom.departmentFilter.value = dept.name;
      switchView("directory");
      renderTable();
    });
    tdAct.appendChild(filterBtn);
    tr.appendChild(tdAct);

    dom.departmentsTableBody.appendChild(tr);
  });
}

// ============================================================================
// Add / Edit Student Modal & CRUD (push, set, update)
// ============================================================================
function openAddStudentModal() {
  resetStudentForm();
  renderDepartmentSelectOptions();
  dom.editStudentKey.value = "";
  dom.studentModalTitle.textContent = "Add Student";
  dom.studentModalSubtitle.textContent = "Create a new student record in Firebase Realtime Database.";
  dom.saveStudentBtnText.textContent = "Save Student";

  // Pre-fill helpful defaults
  dom.fields.studentId.value = generateSuggestedStudentId();
  dom.fields.enrollmentDate.value = new Date().toISOString().split("T")[0];
  dom.fields.status.value = "Active";

  dom.studentModal.hidden = false;
  dom.fields.fullName.focus();
}

function openEditStudentModal(student) {
  resetStudentForm();
  renderDepartmentSelectOptions(student.department);
  dom.editStudentKey.value = student.key;
  dom.studentModalTitle.textContent = "Edit Student";
  dom.studentModalSubtitle.textContent = `Update details for ${student.fullName}.`;
  dom.saveStudentBtnText.textContent = "Update Student";

  dom.fields.studentId.value = student.studentId;
  dom.fields.fullName.value = student.fullName;
  dom.fields.email.value = student.email;
  dom.fields.phone.value = student.phone || "";
  dom.fields.department.value = student.department;
  dom.fields.year.value = student.year;
  dom.fields.enrollmentDate.value = student.enrollmentDate || "";
  dom.fields.status.value = student.status || "Active";

  dom.studentModal.hidden = false;
  dom.fields.fullName.focus();
}

function closeStudentModal() {
  dom.studentModal.hidden = true;
  resetStudentForm();
}

function resetStudentForm() {
  dom.studentForm.reset();
  dom.inlineNewDeptRow.hidden = true;
  dom.inlineNewDeptInput.value = "";
  state.touchedFields.clear();
  Object.keys(dom.fields).forEach((fieldName) => {
    setFieldError(fieldName, "");
  });
}

// ============================================================================
// Add Department Handlers (Inline in Student Modal & Departments Modal)
// ============================================================================
function loadStoredCustomDepartments() {
  try {
    const raw = localStorage.getItem(CUSTOM_DEPARTMENTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((d) => typeof d === "string" && d.trim()) : [];
  } catch {
    return [];
  }
}

function saveStoredCustomDepartments(list) {
  try {
    localStorage.setItem(CUSTOM_DEPARTMENTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function validateDepartmentName(rawName) {
  const name = rawName.trim();
  if (!name) return "Department name is required.";
  if (name.length < 2) return "Department name must be at least 2 characters.";
  if (!/[A-Za-z]/.test(name)) return "Department name must contain letters.";
  return "";
}

async function addNewDepartment(rawName) {
  const trimmed = rawName.trim().replace(/\s+/g, " ");
  const existing = getAllDepartments().find(
    (d) => d.toLowerCase() === trimmed.toLowerCase()
  );

  if (existing) {
    return { name: existing, alreadyExists: true };
  }

  state.customDepartments.push(trimmed);
  saveStoredCustomDepartments(state.customDepartments);

  if (isFirebaseConfigured && database) {
    const departmentsRef = ref(database, "departments");
    const newDeptRef = push(departmentsRef);
    await set(newDeptRef, { name: trimmed, createdAt: Date.now() });
  }

  populateDepartmentFilterOptions();
  if (state.activeView === "departments") {
    renderDepartmentsView();
  }

  return { name: trimmed, alreadyExists: false };
}

async function handleSaveInlineDepartment() {
  const raw = dom.inlineNewDeptInput.value;
  const err = validateDepartmentName(raw);
  if (err) {
    setFieldError("department", err);
    dom.inlineNewDeptInput.focus();
    return;
  }

  try {
    const result = await addNewDepartment(raw);
    renderDepartmentSelectOptions(result.name);
    dom.inlineNewDeptRow.hidden = true;
    dom.inlineNewDeptInput.value = "";
    setFieldError("department", "");
    showToast(
      "success",
      result.alreadyExists ? "Department Selected" : "Department Added",
      result.alreadyExists
        ? `${result.name} already exists and was selected.`
        : `${result.name} was added to the department list.`
    );
  } catch (error) {
    showToast("error", "Add Department Failed", error?.message || "Could not save department.");
  }
}

function openAddDepartmentModal() {
  dom.departmentForm.reset();
  dom.errorNewDepartmentName.textContent = "";
  dom.newDepartmentNameInput.removeAttribute("aria-invalid");
  dom.departmentModal.hidden = false;
  dom.newDepartmentNameInput.focus();
}

function closeAddDepartmentModal() {
  dom.departmentModal.hidden = true;
  dom.departmentForm.reset();
  dom.errorNewDepartmentName.textContent = "";
  dom.newDepartmentNameInput.removeAttribute("aria-invalid");
}

async function handleDepartmentModalSubmit(event) {
  event.preventDefault();
  const raw = dom.newDepartmentNameInput.value;
  const err = validateDepartmentName(raw);
  if (err) {
    dom.errorNewDepartmentName.textContent = err;
    dom.newDepartmentNameInput.setAttribute("aria-invalid", "true");
    dom.newDepartmentNameInput.focus();
    return;
  }

  try {
    const result = await addNewDepartment(raw);
    renderDepartmentSelectOptions(dom.fields.department.value);
    closeAddDepartmentModal();
    showToast(
      "success",
      result.alreadyExists ? "Department Exists" : "Department Added",
      result.alreadyExists
        ? `${result.name} is already in the department list.`
        : `${result.name} was added to the department list.`
    );
  } catch (error) {
    showToast("error", "Add Department Failed", error?.message || "Could not save department.");
  }
}

async function handleStudentFormSubmit(event) {
  event.preventDefault();

  // Validate all fields
  let isFormValid = true;
  Object.keys(dom.fields).forEach((fieldName) => {
    state.touchedFields.add(fieldName);
    if (!validateField(fieldName)) {
      isFormValid = false;
    }
  });

  if (!isFormValid) {
    const firstInvalid = dom.studentForm.querySelector('[aria-invalid="true"]');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  if (!isFirebaseConfigured || !database || !studentsRef) {
    showToast(
      "error",
      "Firebase Not Configured",
      "Please add your Firebase Realtime Database credentials in firebase-config.js first."
    );
    return;
  }

  const editingKey = dom.editStudentKey.value.trim();
  const payload = {
    studentId: dom.fields.studentId.value.trim(),
    fullName: dom.fields.fullName.value.trim(),
    email: dom.fields.email.value.trim(),
    phone: dom.fields.phone.value.trim(),
    department: dom.fields.department.value.trim(),
    year: dom.fields.year.value.trim(),
    enrollmentDate: dom.fields.enrollmentDate.value.trim(),
    status: dom.fields.status.value.trim(),
  };

  setSavingState(true, Boolean(editingKey));

  try {
    if (editingKey) {
      // UPDATE existing record using update()
      const targetRef = ref(database, `students/${editingKey}`);
      await update(targetRef, {
        ...payload,
        updatedAt: Date.now(),
      });
      closeStudentModal();
      showToast("success", "Student Updated", `${payload.fullName} was updated in real time.`);
    } else {
      // CREATE new record using push() and set()
      const newStudentRef = push(studentsRef);
      const now = Date.now();
      await set(newStudentRef, {
        ...payload,
        createdAt: now,
        updatedAt: now,
      });
      closeStudentModal();
      showToast("success", "Student Added", `${payload.fullName} was added to the directory.`);
    }
  } catch (error) {
    showToast(
      "error",
      editingKey ? "Update Failed" : "Save Failed",
      error?.message || "Could not write to Firebase Realtime Database."
    );
  } finally {
    setSavingState(false, Boolean(editingKey));
  }
}

function setSavingState(isSaving, isEdit) {
  state.isSaving = isSaving;
  dom.saveStudentBtn.disabled = isSaving;
  dom.cancelStudentModalBtn.disabled = isSaving;
  dom.closeStudentModalBtn.disabled = isSaving;
  dom.saveSpinner.hidden = !isSaving;
  dom.saveStudentBtnText.textContent = isSaving
    ? isEdit
      ? "Updating..."
      : "Saving..."
    : isEdit
    ? "Update Student"
    : "Save Student";
}

// ============================================================================
// Delete Confirmation Modal & CRUD (remove)
// ============================================================================
function openDeleteModal(student) {
  state.deleteTargetKey = student.key;
  dom.deleteTargetName.textContent = student.fullName;
  dom.deleteTargetMeta.textContent = `${student.studentId} · ${student.email}`;
  dom.deleteModal.hidden = false;
  dom.cancelDeleteBtn.focus();
}

function closeDeleteModal() {
  state.deleteTargetKey = null;
  dom.deleteModal.hidden = true;
}

async function handleConfirmDelete() {
  if (!state.deleteTargetKey) return;

  if (!isFirebaseConfigured || !database) {
    showToast(
      "error",
      "Firebase Not Configured",
      "Configure firebase-config.js before deleting records."
    );
    return;
  }

  const targetKey = state.deleteTargetKey;
  const studentName = dom.deleteTargetName.textContent;
  setDeletingState(true);

  try {
    const targetRef = ref(database, `students/${targetKey}`);
    await remove(targetRef);
    closeDeleteModal();
    showToast("success", "Record Deleted", `${studentName} was removed from the database.`);
  } catch (error) {
    showToast(
      "error",
      "Delete Failed",
      error?.message || "Could not delete record from Firebase Realtime Database."
    );
  } finally {
    setDeletingState(false);
  }
}

function setDeletingState(isDeleting) {
  state.isDeleting = isDeleting;
  dom.confirmDeleteBtn.disabled = isDeleting;
  dom.cancelDeleteBtn.disabled = isDeleting;
  dom.closeDeleteModalBtn.disabled = isDeleting;
  dom.deleteSpinner.hidden = !isDeleting;
  dom.confirmDeleteBtnText.textContent = isDeleting ? "Deleting..." : "Delete Record";
}

// ============================================================================
// Form Validation
// ============================================================================
function validateField(fieldName) {
  const input = dom.fields[fieldName];
  const value = input.value.trim();
  const editingKey = dom.editStudentKey.value.trim();
  let errorMsg = "";

  switch (fieldName) {
    case "studentId": {
      if (!value) {
        errorMsg = "Student ID is required.";
      } else if (!/^[A-Za-z0-9_-]{3,24}$/.test(value)) {
        errorMsg = "Use 3–24 letters, numbers, hyphens, or underscores.";
      } else {
        const duplicate = state.students.find(
          (s) => s.studentId.toLowerCase() === value.toLowerCase() && s.key !== editingKey
        );
        if (duplicate) {
          errorMsg = "This Student ID is already assigned to another record.";
        }
      }
      break;
    }

    case "fullName": {
      if (!value) {
        errorMsg = "Full name is required.";
      } else if (value.length < 2) {
        errorMsg = "Full name must be at least 2 characters.";
      } else if (!/[A-Za-z]/.test(value)) {
        errorMsg = "Full name must contain alphabetic characters.";
      }
      break;
    }

    case "email": {
      if (!value) {
        errorMsg = "Email address is required.";
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
        errorMsg = "Enter a valid email address (e.g. name@university.edu).";
      } else {
        const duplicate = state.students.find(
          (s) => s.email.toLowerCase() === value.toLowerCase() && s.key !== editingKey
        );
        if (duplicate) {
          errorMsg = "This email address is already registered.";
        }
      }
      break;
    }

    case "phone": {
      if (value) {
        const digitCount = value.replace(/\D/g, "").length;
        if (!/^[+\d\s().-]{7,24}$/.test(value) || digitCount < 7) {
          errorMsg = "Enter a valid phone number with at least 7 digits.";
        }
      }
      break;
    }

    case "department": {
      if (!value || value === "__add_new__") {
        errorMsg =
          value === "__add_new__"
            ? "Enter the new department name and click Add."
            : "Select a department.";
      }
      break;
    }

    case "year": {
      if (!value) {
        errorMsg = "Select an academic year.";
      }
      break;
    }

    case "enrollmentDate": {
      if (!value) {
        errorMsg = "Enrollment date is required.";
      }
      break;
    }

    case "status": {
      if (!value) {
        errorMsg = "Select an enrollment status.";
      }
      break;
    }

    default:
      break;
  }

  setFieldError(fieldName, errorMsg);
  return errorMsg === "";
}

function setFieldError(fieldName, message) {
  const input = dom.fields[fieldName];
  const errorEl = document.getElementById(`error-${fieldName}`);
  if (!input || !errorEl) return;

  errorEl.textContent = message;
  if (message) {
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", `error-${fieldName}`);
  } else {
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-describedby");
  }
}

// ============================================================================
// Utilities & CSV Export & Toast Feedback
// ============================================================================
function generateSuggestedStudentId() {
  const year = new Date().getFullYear();
  let nextNum = state.students.length + 1;
  const existingIds = new Set(state.students.map((s) => s.studentId.toLowerCase()));
  let candidate = `STU-${year}-${String(nextNum).padStart(3, "0")}`;

  while (existingIds.has(candidate.toLowerCase())) {
    nextNum += 1;
    candidate = `STU-${year}-${String(nextNum).padStart(3, "0")}`;
  }
  return candidate;
}

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function exportFilteredStudentsCsv() {
  const records = getFilteredAndSortedStudents();
  if (records.length === 0) {
    showToast("error", "Nothing to Export", "There are no student records in the current view.");
    return;
  }

  const headers = [
    "Student ID",
    "Full Name",
    "Email",
    "Phone",
    "Department",
    "Academic Year",
    "Enrollment Date",
    "Status",
  ];

  const escapeCsvCell = (val) => {
    const str = String(val ?? "");
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((s) =>
    [
      s.studentId,
      s.fullName,
      s.email,
      s.phone,
      s.department,
      s.year,
      s.enrollmentDate,
      s.status,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  const csvContent = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `students-export-${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  showToast("success", "CSV Exported", `Downloaded ${records.length} student records.`);
}

function showToast(type, title, message) {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.setAttribute("role", "status");

  const content = document.createElement("div");
  content.className = "toast-content";

  const iconWrap = document.createElement("span");
  iconWrap.className = "toast-icon";
  iconWrap.setAttribute("aria-hidden", "true");
  iconWrap.innerHTML =
    type === "success"
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;

  const textWrap = document.createElement("div");
  const titleEl = document.createElement("div");
  titleEl.className = "toast-title";
  titleEl.textContent = title;

  const msgEl = document.createElement("div");
  msgEl.className = "toast-message";
  msgEl.textContent = message;

  textWrap.appendChild(titleEl);
  textWrap.appendChild(msgEl);

  content.appendChild(iconWrap);
  content.appendChild(textWrap);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "toast-close";
  closeBtn.setAttribute("aria-label", "Dismiss notification");
  closeBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
  closeBtn.addEventListener("click", () => toast.remove());

  toast.appendChild(content);
  toast.appendChild(closeBtn);
  dom.toastRegion.appendChild(toast);

  setTimeout(() => {
    if (toast.parentElement) {
      toast.remove();
    }
  }, 4500);
}

// Start Application
init();
