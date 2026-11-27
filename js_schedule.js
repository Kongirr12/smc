/* ============================================================
 *  Smart School Office — js_schedule
 *  ระบบตารางสอน มาตรฐาน สพฐ.
 * ============================================================ */

if (typeof normalizeGradeLevel !== 'function') {
  function normalizeGradeLevel(str) {
    if (!str) return '';
    return String(str).trim().split('/')[0].trim();
  }
}

/* ---------- State ---------- */
const SchedState = {
  tab         : 'class',
  academic_year: '',
  semester    : '1',
  classroom   : '',
  teacher_id  : '',
  classrooms  : [],
  teachers    : [],
  entries     : null,
  periods     : null,
  rooms       : [],
  subjects    : [],
  isDirty     : false,
  dragDropMode: false
};

/* ---------- สีตามกลุ่มสาระ ---------- */
const SUBJECT_COLORS = {
  'ภาษาไทย'           :'#DC2626',
  'คณิตศาสตร์'         :'#4F46E5',
  'วิทยาศาสตร์'        :'#10B981',
  'สังคมศึกษาฯ'        :'#F59E0B',
  'สุขศึกษาและพลศึกษา' :'#EC4899',
  'ศิลปะ'              :'#8B5CF6',
  'การงานอาชีพ'         :'#06B6D4',
  'ภาษาต่างประเทศ'     :'#84CC16',
  'กิจกรรมพัฒนาผู้เรียน':'#6366F1'
};
const DAYS = [
  { no:1, label:'จันทร์',    short:'จ.' },
  { no:2, label:'อังคาร',   short:'อ.' },
  { no:3, label:'พุธ',      short:'พ.' },
  { no:4, label:'พฤหัสบดี', short:'พฤ.' },
  { no:5, label:'ศุกร์',    short:'ศ.' }
];


/* ============================================================
 *  ENTRY POINT
 * ============================================================ */
function renderSchedule(container) {
  const config = (APP.dashboardData && APP.dashboardData.config) || {};
  SchedState.academic_year = config.academic_year || String(new Date().getFullYear() + 543);
  SchedState.semester = config.semester || '1';
  
  if (APP.role === 'teacher' && SchedState.tab === 'class') {
    // If first load and it's a teacher, default to 'teacher' tab instead of 'class' if desired
    SchedState.tab = 'teacher';
  }

  container.innerHTML = `
    ${pageHeader('ตารางสอน', 'bxs-calendar-check', '')}

    <!-- Top Control Bar -->
    <div class="page-card mb-3">
      <div class="page-card-body" style="padding:12px 18px;">
        <div class="flex flex-wrap items-center gap-3">
          <div class="flex items-center gap-2">
            <span class="text-sm font-semibold text-slate-600">ปีการศึกษา\x3c/span>
            <select id="schedYear" class="sched-select" onchange="onSchedYearSemChange()">
              ${[0,1,2].map(i => {
                const y = String(new Date().getFullYear() + 543 - i);
                return `<option value="${y}" ${SchedState.academic_year===y?'selected':''}>${y}\x3c/option>`;
              }).join('')}
            \x3c/select>
          \x3c/div>
          <div class="flex items-center gap-2">
            <span class="text-sm font-semibold text-slate-600">ภาคเรียน\x3c/span>
            <select id="schedSem" class="sched-select" onchange="onSchedYearSemChange()">
              <option value="1" ${SchedState.semester==='1'?'selected':''}>1\x3c/option>
              <option value="2" ${SchedState.semester==='2'?'selected':''}>2\x3c/option>
            \x3c/select>
          \x3c/div>
          <div class="flex-1">\x3c/div>
          ${APP.role !== 'teacher' ? `
          <button class="btn btn-light" onclick="openCopyScheduleDlg()" title="คัดลอกตารางสอน"><i class='bx bx-copy'><\/i> Copy ตารางสอน<\/button>
          <button class="btn btn-light" onclick="openConflictReport()" title="ตรวจสอบ Conflict"><i class='bx bx-error-alt text-warning' ><\/i> ตรวจ Conflict<\/button>
          ` : ''}
        \x3c/div>
      \x3c/div>
    \x3c/div>

    <!-- Tabs -->
    <div class="page-card">
      <div class="page-card-body">
        <div style="display:flex; gap:2px; flex-wrap:wrap; margin-bottom:18px; background:#F1F5F9; border-radius:12px; padding:4px;">
          ${[
            { id:'class',   icon:'bxs-building',         label:'รายห้องเรียน' },
            { id:'teacher', icon:'bxs-user-detail',      label:'ตารางของฉัน' },
            { id:'all',     icon:'bxs-grid-alt',         label:'ภาพรวมทุกห้อง' },
            { id:'rooms',   icon:'bxs-door-open',        label:'ห้องสอน',            teacherHide: true },
            { id:'periods', icon:'bx-time-five',         label:'ตั้งค่าคาบเรียน', teacherHide: true }
          ].filter(t => APP.role !== 'teacher' || !t.teacherHide).map(t => `
            <button id="stab_${t.id}" class="sched-tab ${SchedState.tab===t.id?'active':''}"
                    onclick="switchSchedTab('${t.id}')">
              <i class='bx ${t.icon}'>\x3c/i> ${t.label}
            \x3c/button>
          `).join('')}
        \x3c/div>

        <div id="schedContent">
          <div class="empty-state"><i class='bx bx-loader-alt bx-spin'>\x3c/i>กำลังโหลด...\x3c/div>
        \x3c/div>
      \x3c/div>
    \x3c/div>

    <style>
      .sched-select {
        padding:6px 10px; border:1.5px solid #E2E8F0; border-radius:8px;
        font-family:inherit; font-size:13px; background:#F8FAFC; font-weight:600;
      }
      .sched-select:focus { outline:none; border-color:#4F46E5; }
      .sched-tab {
        flex:1; min-width:130px; padding:9px 14px; border-radius:8px;
        border:none; background:transparent; font-family:inherit;
        font-size:13px; font-weight:600; color:#64748B; cursor:pointer;
        display:inline-flex; align-items:center; justify-content:center; gap:6px;
        transition:all .15s;
      }
      .sched-tab:hover { background:rgba(255,255,255,.7); color:#3730A3; }
      .sched-tab.active { background:white; color:#3730A3; box-shadow:0 2px 8px rgba(0,0,0,.08); }
    \x3c/style>
  `;

  if (SchedState.entries && SchedState.periods && SchedState.subjects && SchedState.subjects.length > 0) {
    renderSchedTab();
    loadSchedData(true);
  } else {
    loadSchedData();
  }
}

function checkDirtyState(callback) {
  if (SchedState.isDirty) {
    Swal.fire({
      title: 'คุณมีตารางที่ยังไม่ได้บันทึก',
      text: 'การเปลี่ยนหน้าจะทำให้ข้อมูลที่จัดไว้หายไป ต้องการบันทึกก่อนหรือไม่?',
      icon: 'warning',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'บันทึกตาราง',
      denyButtonText: 'ทิ้งการเปลี่ยนแปลง',
      cancelButtonText: 'ยกเลิก'
    }).then(r => {
      if (r.isConfirmed) {
         saveClassScheduleBatch();
      } else if (r.isDenied) {
         SchedState.isDirty = false;
         callback();
      } else {
         if (document.getElementById('schedClassroom')) document.getElementById('schedClassroom').value = SchedState.classroom;
         if (document.getElementById('schedYear')) document.getElementById('schedYear').value = SchedState.academic_year;
         if (document.getElementById('schedSem')) document.getElementById('schedSem').value = SchedState.semester;
      }
    });
  } else {
    callback();
  }
}

function onSchedYearSemChange() {
  checkDirtyState(() => {
    SchedState.academic_year = document.getElementById('schedYear').value;
    SchedState.semester      = document.getElementById('schedSem').value;
    loadSchedData();
  });
}

function switchSchedTab(tab) {
  checkDirtyState(() => {
    SchedState.tab = tab;
    document.querySelectorAll('.sched-tab').forEach(el => {
      el.classList.toggle('active', el.id === 'stab_' + tab);
    });
    // If switching back to class view and data wasn't reloaded, it might need reload, 
    // but we can just render the tab, as checkDirtyState handles the "discard" by loading fresh.
    if(tab !== 'class') loadSchedData(); // ensure fresh data when leaving class view
    renderSchedTab();
  });
}

function loadSchedData(silent) {
  const content = document.getElementById('schedContent');
  if (content && !silent && (!SchedState.entries || !SchedState.periods || !SchedState.subjects || SchedState.subjects.length === 0)) {
    content.innerHTML = '<div class="empty-state"><i class="bx bx-loader-alt bx-spin">\x3c/i>กำลังโหลดข้อมูล...\x3c/div>';
  }

  const finalizeSchedLoad = () => {
    // เลือกห้องเรียนแรกเป็นค่าเริ่มต้นหากยังไม่ได้เลือก
    if (!SchedState.classroom && SchedState.classrooms && SchedState.classrooms.length > 0) {
      SchedState.classroom = SchedState.classrooms[0];
    }
    // ถ้าเป็นครู / เจ้าหน้าที่ / รอง ผอ. / ผอ. → ตรวจหาโปรไฟล์ตัวเองอัตโนมัติ
    if (Array.isArray(SchedState.teachers) && APP.user) {
      if (['teacher', 'staff', 'deputy', 'director'].includes(APP.role) || !SchedState.teacher_id) {
        const uName = (APP.user.name || '').trim();
        const uUser = (APP.user.username || '').toLowerCase().trim();
        const own = SchedState.teachers.find(t => {
          if (!t) return false;
          if (t.id && (t.id === APP.user.id || t.id === APP.user.personnel_id)) return true;
          if (t.personnel_id && String(t.personnel_id).toLowerCase().trim() === uUser) return true;
          if (t.name && uName && (t.name.trim() === uName || t.name.includes(uName) || uName.includes(t.name.trim()))) return true;
          if (APP.role === 'director' && (String(t.personnel_id).toLowerCase() === 'director' || (t.name && (t.name.includes('อธิการ') || t.name.includes('สุขศรี'))))) return true;
          if (APP.role === 'deputy' && (String(t.personnel_id).toLowerCase() === 'deputy' || (t.name && (t.name.includes('สันติ') || t.name.includes('อุดคำ'))))) return true;
          return false;
        });
        if (own && (!SchedState.teacher_id || APP.role === 'teacher')) {
          SchedState.teacher_id = own.id;
        }
      }
    }
    renderSchedTab();
  };

  // Single-trip bundled load via getSchedule (returns entries, classrooms, teachers, periods, rooms, subjects in 1 call)
  google.script.run
    .withSuccessHandler(res => {
      if (res && res.status === 'success') {
        SchedState.entries    = res.data || [];
        SchedState.classrooms = res.classrooms || [];
        SchedState.teachers   = res.teachers || [];
        if (Array.isArray(res.periods)) {
          SchedState.periods = res.periods;
        }
        if (Array.isArray(res.rooms)) {
          SchedState.rooms = res.rooms;
        }
        if (Array.isArray(res.subjects)) {
          SchedState.subjects = res.subjects;
        }
        // Fallback only if backend did not bundle periods/rooms/subjects
        if (!Array.isArray(res.periods) || !Array.isArray(res.rooms) || !Array.isArray(res.subjects)) {
          let pending = 0;
          const checkFallback = () => { if (--pending <= 0) finalizeSchedLoad(); };
          if (!Array.isArray(res.periods)) {
            pending++;
            google.script.run
              .withSuccessHandler(r => { if (r && r.status === 'success' && r.data) SchedState.periods = r.data.periods || []; checkFallback(); })
              .withFailureHandler(checkFallback)
              .getPeriodConfig(SchedState.academic_year, SchedState.semester, APP.token);
          }
          if (!Array.isArray(res.rooms)) {
            pending++;
            google.script.run
              .withSuccessHandler(r => { if (r && r.status === 'success') SchedState.rooms = r.data || []; checkFallback(); })
              .withFailureHandler(checkFallback)
              .getRooms({}, APP.token);
          }
          if (!Array.isArray(res.subjects)) {
            pending++;
            google.script.run
              .withSuccessHandler(r => { if (r && r.status === 'success') SchedState.subjects = r.data || []; checkFallback(); })
              .withFailureHandler(checkFallback)
              .getSubjects({ per_page: 1000, academic_year: SchedState.academic_year, all_subjects: true }, APP.token);
          }
          if (pending === 0) finalizeSchedLoad();
          return;
        }
      }
      finalizeSchedLoad();
    })
    .withFailureHandler(() => finalizeSchedLoad())
    .getSchedule({ academic_year: SchedState.academic_year, semester: SchedState.semester, view: 'all' }, APP.token);
}

function renderSchedTab() {
  const tab = SchedState.tab;
  if (tab === 'class')   renderClassView();
  else if (tab === 'teacher') renderTeacherView();
  else if (tab === 'all')     renderAllView();
  else if (tab === 'rooms')   renderRoomsTab();
  else if (tab === 'periods') renderPeriodsTab();
}


/* ============================================================
 *  TAB 1 — รายห้องเรียน
 * ============================================================ */
function renderClassView() {
  const area = document.getElementById('schedContent');
  if (!area) return;
  area.innerHTML = `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <div class="flex items-center gap-2">
        <span class="text-sm font-semibold text-slate-600 whitespace-nowrap">ชั้นเรียน\x3c/span>
        <select id="schedClassroom" class="sched-select" onchange="onClassroomChange()">
          <option value="">เลือกชั้นเรียน\x3c/option>
          ${SchedState.classrooms.map(c => `<option value="${escapeHTML(c)}" ${SchedState.classroom===c?'selected':''}>${escapeHTML(c)}\x3c/option>`).join('')}
        \x3c/select>
      \x3c/div>
      <div class="flex-1">\x3c/div>
      ${SchedState.classroom ? `
        ${['admin', 'director', 'deputy', 'staff'].includes(APP.role) ? `
        <label style="display:flex; align-items:center; gap:6px; cursor:pointer; background:#F1F5F9; padding:6px 12px; border-radius:8px; margin-right:8px; border:1px solid #E2E8F0;">
          <input type="checkbox" id="toggleDragDrop" ${SchedState.dragDropMode ? 'checked' : ''} onchange="toggleDragDropMode(this.checked)" style="accent-color:#4F46E5; width:16px; height:16px; cursor:pointer;">
          <span style="font-size:13px; font-weight:600; color:#475569;">โหมด Drag & Drop</span>
        \x3c/label>
        <button id="btnSaveSchedule" class="btn btn-primary" onclick="saveClassScheduleBatch()" style="${SchedState.isDirty && SchedState.dragDropMode ? '' : 'display:none;'}">
          <i class='bx bx-save'>\x3c/i> บันทึกตาราง
        \x3c/button>
        ` : ''}
        <button class="btn btn-light" onclick="printClassSchedule()">
          <i class='bx bx-printer'>\x3c/i> พิมพ์ห้องนี้
        \x3c/button>
        <button class="btn btn-light" onclick="printAllClassSchedules()">
          <i class='bx bx-printer'>\x3c/i> พิมพ์ทั้งหมด
        \x3c/button>
        <button class="btn btn-light" onclick="exportClassScheduleXLS()">
          <i class='bx bx-download'>\x3c/i> Excel
        \x3c/button>
        ${['admin', 'director', 'deputy', 'staff'].includes(APP.role) ? `
        <button class="btn btn-light text-danger"  onclick="clearClassScheduleConfirm()">
          <i class='bx bx-trash'>\x3c/i> ล้างตาราง
        \x3c/button>
        ` : ''}
      ` : ''}
    \x3c/div>

    <div id="classGridArea">
      ${SchedState.classroom ? `
        <div class="flex flex-col md:flex-row gap-4 items-start">
          ${SchedState.dragDropMode ? `
          <div id="subjectPaletteBox" class="w-full md:w-1/4 bg-slate-50 border border-slate-200 rounded-xl p-3 shadow-sm" style="max-height:600px; overflow-y:auto;">
            <div class="text-sm font-semibold text-slate-700 mb-2 flex items-center justify-between border-b border-slate-200 pb-2">
              <span class="flex items-center gap-1.5"><i class='bx bx-book-open text-indigo-600'>\x3c/i> ลากรายวิชา\x3c/span>
              <span class="text-[10px] text-slate-400 font-normal">ลากลงตาราง\x3c/span>
            \x3c/div>
            ${buildSubjectPalette()}
          \x3c/div>
          ` : ''}
          <div id="schedGridWrapper" class="${SchedState.dragDropMode ? 'w-full md:w-3/4' : 'w-full'} overflow-x-auto">
            ${buildScheduleGrid('class')}
          \x3c/div>
        \x3c/div>
      ` : `
        <div class="empty-state w-full">
          <i class='bx bxs-calendar-check'>\x3c/i>
          เลือกชั้นเรียนเพื่อดูและแก้ไขตารางสอน
        \x3c/div>`}
    \x3c/div>
    ${schedLegend()}
  `;
}

function toggleDragDropMode(checked) {
  if (!checked && SchedState.isDirty) {
    Swal.fire({
      title: 'คุณมีตารางที่ยังไม่ได้บันทึก',
      text: 'การปิดโหมด Drag & Drop จะทิ้งข้อมูลที่ยังไม่ได้บันทึก ต้องการบันทึกก่อนหรือไม่?',
      icon: 'warning',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'บันทึกตาราง',
      denyButtonText: 'ทิ้งการเปลี่ยนแปลง',
      cancelButtonText: 'ยกเลิก'
    }).then(r => {
      if (r.isConfirmed) {
         document.getElementById('toggleDragDrop').checked = true;
         saveClassScheduleBatch();
      } else if (r.isDenied) {
         SchedState.isDirty = false;
         SchedState.dragDropMode = false;
         loadSchedData();
      } else {
         document.getElementById('toggleDragDrop').checked = true;
      }
    });
    return;
  }
  SchedState.dragDropMode = checked;
  renderClassView();
}

function buildSubjectPalette() {
  if (!SchedState.subjects || SchedState.subjects.length === 0) {
    return '<div class="text-xs text-slate-500 py-3 text-center"><i class="bx bx-loader-alt bx-spin mr-1"></i>กำลังโหลดรายวิชา... หรือไม่มีรายวิชาในระบบ\x3c/div>';
  }
  const clsMatch = SchedState.classroom || ''; // e.g. ม.1/1
  const targetGrade = normalizeGradeLevel(clsMatch); // e.g. ม.1
  
  // กรองตามระดับชั้นของห้องเรียน (เช่น ม.1)
  let relevant = SchedState.subjects.filter(s => {
    if (!s.grade_level) return true;
    const sGrade = normalizeGradeLevel(s.grade_level);
    if (sGrade === targetGrade || String(s.grade_level).trim() === clsMatch) return true;
    if (s.subject_type === 'activity' || s.subject_group === 'กิจกรรมพัฒนาผู้เรียน') return true;
    const gStr = String(s.grade_level).trim();
    if (gStr.includes('ทุก') || gStr.includes('รวม') || gStr.includes('กิจกรรม')) return true;
    if (['ม.1','ม.2','ม.3'].includes(targetGrade) && (gStr.includes('ม.ต้น') || gStr.includes('1-3') || gStr.includes('1-ม.3'))) return true;
    if (['ม.4','ม.5','ม.6'].includes(targetGrade) && (gStr.includes('ม.ปลาย') || gStr.includes('4-6') || gStr.includes('4-ม.6'))) return true;
    return false;
  });
  
  if (relevant.length === 0) {
    return `
      <div class="text-xs text-slate-500 py-3 text-center">
        <i class='bx bx-info-circle text-amber-500 text-lg mb-1 block'>\x3c/i>
        ไม่มีรายวิชาสำหรับระดับชั้น <b>${escapeHTML(targetGrade || clsMatch)}\x3c/b>
        <div class="text-[11px] text-slate-400 mt-1">สามารถเพิ่มรายวิชาได้ที่เมนู "งานวิชาการ"\x3c/div>
      \x3c/div>
    `;
  }

  // กรองตามเทอมที่เลือก
  const curSem = String(SchedState.semester || '1').trim();
  const semRelevant = relevant.filter(s => !s.semester || String(s.semester).trim() === '' || String(s.semester).trim() === curSem);
  
  // ถ้ามีวิชาที่ตรงเทอมให้แสดงตรงเทอม ถ้าไม่มีให้แสดงวิชาทั้งหมดของชั้นนั้น
  const displaySubjects = (semRelevant.length > 0) ? semRelevant : relevant;
  const isFallbackSem = (semRelevant.length === 0 && relevant.length > 0);

  return `
    ${isFallbackSem ? `
      <div class="mb-2 p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-800 leading-tight">
        <i class='bx bx-info-circle mr-0.5'>\x3c/i> ไม่พบวิชาที่ระบุเทอม ${escapeHTML(curSem)} (แสดงรายวิชาทั้งหมดของชั้น ${escapeHTML(targetGrade || clsMatch)})
      \x3c/div>
    ` : ''}
    <div class="space-y-1.5">
      ${displaySubjects.map(s => {
        const color = SUBJECT_COLORS[s.subject_group] || '#64748B';
        const semTag = s.semester ? `เทอม ${escapeHTML(s.semester)}` : 'ทุกเทอม';
        const placedCount = SchedState.entries.filter(e => 
          e.classroom === SchedState.classroom && 
          (String(e.subject_id) === String(s.id) || (s.subject_code && e.subject_code === s.subject_code))
        ).length;
        return `
          <div class="entry-card mb-2" draggable="true" 
               ondragstart="onDragSubjectStart(event, '${s.id}')"
               ondragend="onDragEndSchedule(event)"
               style="border-color:${color}; background:white; min-height:48px; cursor:grab; transition:all 0.15s ease;"
               title="${escapeHTML(s.subject_code||'')} ${escapeHTML(s.subject_name)} · ${escapeHTML(s.grade_level||'')} (${semTag})">
            <div class="entry-bar" style="background:${color};">\x3c/div>
            <div class="entry-body py-1.5 px-2">
              <div class="flex items-start justify-between gap-1">
                <div class="entry-subject font-semibold text-slate-800" style="font-size:12px; line-height:1.2;">
                  ${s.subject_code ? `<span class="font-mono text-slate-500 mr-1">${escapeHTML(s.subject_code)}</span>` : ''}${escapeHTML(s.subject_name)}
                \x3c/div>
                ${placedCount > 0 ? `<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200 shrink-0" title="จัดในตารางแล้ว ${placedCount} คาบ">${placedCount} คาบ\x3c/span>` : ''}
              \x3c/div>
              <div class="entry-teacher flex justify-between items-center text-[11px] text-slate-500 mt-1">
                <span class="truncate max-w-[120px]"><i class='bx bx-user text-slate-400'>\x3c/i> ${escapeHTML(s.teacher_name || 'ไม่ระบุครู')}\x3c/span>
                <span class="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-medium">${escapeHTML(s.grade_level || '')}${s.semester ? ` T${s.semester}` : ''}\x3c/span>
              \x3c/div>
            \x3c/div>
          \x3c/div>
        `;
      }).join('')}    \x3c/div>
  `;
}

function onDragSubjectStart(event, subjectId) {
  const payload = {
    source: 'palette',
    subjectId: subjectId
  };
  try {
    event.dataTransfer.setData('text/plain', JSON.stringify(payload));
    event.dataTransfer.setData('subjectId', subjectId);
  } catch(e) {}
  event.dataTransfer.effectAllowed = 'copy';
  window._draggedScheduleItem = payload;
  document.body.classList.add('is-dragging-schedule');
}

function onDragGridEntryStart(event, dayNo, periodNo) {
  event.stopPropagation();
  const payload = {
    source: 'grid',
    classroom: SchedState.classroom,
    fromDay: Number(dayNo),
    fromPeriod: Number(periodNo)
  };
  try {
    event.dataTransfer.setData('text/plain', JSON.stringify(payload));
  } catch(e) {}
  event.dataTransfer.effectAllowed = 'move';
  window._draggedScheduleItem = payload;
  document.body.classList.add('is-dragging-schedule');
  const card = event.currentTarget;
  if (card) {
    card.classList.add('is-being-dragged');
    window._draggedCardEl = card;
  }
}

function onDragEndSchedule(event) {
  document.body.classList.remove('is-dragging-schedule');
  window._draggedScheduleItem = null;
  if (window._draggedCardEl) {
    window._draggedCardEl.classList.remove('is-being-dragged');
    window._draggedCardEl = null;
  }
  document.querySelectorAll('.sched-cell.drag-over').forEach(el => {
    el._dragCounter = 0;
    el.classList.remove('drag-over');
  });
}

function onDragEnterGrid(event) {
  event.preventDefault();
  const cell = event.currentTarget;
  cell._dragCounter = (cell._dragCounter || 0) + 1;
  cell.classList.add('drag-over');
}

function onDragOverGrid(event) {
  event.preventDefault();
  const isMove = window._draggedScheduleItem && window._draggedScheduleItem.source === 'grid';
  event.dataTransfer.dropEffect = isMove ? 'move' : 'copy';
  const cell = event.currentTarget;
  if (!cell.classList.contains('drag-over')) {
    cell.classList.add('drag-over');
  }
}

function onDragLeaveGrid(event) {
  const cell = event.currentTarget;
  cell._dragCounter = (cell._dragCounter || 1) - 1;
  if (cell._dragCounter <= 0) {
    cell._dragCounter = 0;
    cell.classList.remove('drag-over');
  }
}

function onDropGrid(event, dayNo, periodNo) {
  event.preventDefault();
  event.stopPropagation();
  const cell = event.currentTarget;
  cell._dragCounter = 0;
  cell.classList.remove('drag-over');
  document.body.classList.remove('is-dragging-schedule');
  if (window._draggedCardEl) {
    window._draggedCardEl.classList.remove('is-being-dragged');
    window._draggedCardEl = null;
  }

  let payload = null;
  try {
    const raw = event.dataTransfer.getData('text/plain');
    if (raw) payload = JSON.parse(raw);
  } catch(e) {}

  if (!payload && window._draggedScheduleItem) {
    payload = window._draggedScheduleItem;
  }

  if (!payload) {
    const sId = event.dataTransfer.getData('subjectId');
    if (sId) payload = { source: 'palette', subjectId: sId };
  }

  if (!payload) return;

  const targetDay = Number(dayNo);
  const targetPeriod = Number(periodNo);

  // กรณีที่ 1: ลากย้ายหรือสลับจากช่องเดิมในตาราง
  if (payload.source === 'grid') {
    const fromDay = Number(payload.fromDay);
    const fromPeriod = Number(payload.fromPeriod);

    if (fromDay === targetDay && fromPeriod === targetPeriod) {
      window._draggedScheduleItem = null;
      return;
    }

    const sourceEntry = SchedState.entries.find(e => 
      e.classroom === SchedState.classroom && 
      Number(e.day) === fromDay && 
      Number(e.period_no) === fromPeriod
    );
    if (!sourceEntry) {
      window._draggedScheduleItem = null;
      return;
    }

    const targetIdx = SchedState.entries.findIndex(e => 
      e.classroom === SchedState.classroom && 
      Number(e.day) === targetDay && 
      Number(e.period_no) === targetPeriod
    );

    if (targetIdx >= 0) {
      // สลับตำแหน่ง 2 ช่อง (SWAP)
      const targetEntry = SchedState.entries[targetIdx];
      targetEntry.day = fromDay;
      targetEntry.period_no = fromPeriod;
      sourceEntry.day = targetDay;
      sourceEntry.period_no = targetPeriod;
      showToast('info', 'สลับคาบสอนเรียบร้อย');
    } else {
      // ย้ายตำแหน่งไปยังช่องว่าง (MOVE)
      sourceEntry.day = targetDay;
      sourceEntry.period_no = targetPeriod;
      showToast('info', 'ย้ายคาบสอนเรียบร้อย');
    }

    sourceEntry.academic_year = sourceEntry.academic_year || SchedState.academic_year;
    sourceEntry.semester = sourceEntry.semester || SchedState.semester;
    sourceEntry.classroom = sourceEntry.classroom || SchedState.classroom;

    SchedState.isDirty = true;
    toggleSaveButton();
    renderClassViewKeepScroll();
    window._draggedScheduleItem = null;
    return;
  }

  // กรณีที่ 2: ลากวิชาใหม่จาก Sidebar Palette เข้ามาในตาราง
  if (payload.source === 'palette') {
    const subjectId = payload.subjectId;
    if (!subjectId) return;

    const subject = SchedState.subjects.find(s => String(s.id) === String(subjectId));
    if (!subject) return;

    const tIds = subject.teacher_id ? String(subject.teacher_id).split(',').map(s=>s.trim()).filter(s=>s) : [];
    let tNames = [], tShorts = [];
    tIds.forEach(tid => {
       const t = SchedState.teachers.find(x=>String(x.id)===String(tid)) || {};
       if(t.name) {
          tNames.push(t.name);
          tShorts.push(t.first_name || t.name);
       }
    });

    const teacherName = tNames.length > 0 ? tNames.join(', ') : (subject.teacher_name || '');
    const teacherShort = tShorts.length > 0 ? tShorts.join(', ') : (subject.teacher_name || '');

    const data = {
      id: 'temp_' + Date.now() + '_' + Math.floor(Math.random()*1000),
      _kind: 'schedule_entry',
      classroom: SchedState.classroom,
      day: targetDay,
      period_no: targetPeriod,
      subject_id: subject.id,
      subject_name: subject.subject_name || '',
      subject_code: subject.subject_code || '',
      subject_group: subject.subject_group || '',
      teacher_id: subject.teacher_id || '',
      teacher_name: teacherName,
      teacher_short: teacherShort,
      room_id: '',
      room_name: '',
      activity_label: '',
      color: SUBJECT_COLORS[subject.subject_group || ''] || '#64748B',
      note: '',
      academic_year: SchedState.academic_year,
      semester: SchedState.semester
    };

    const idx = SchedState.entries.findIndex(e => e.classroom === SchedState.classroom && Number(e.day) === targetDay && Number(e.period_no) === targetPeriod);
    if (idx >= 0) SchedState.entries.splice(idx, 1);
    SchedState.entries.push(data);

    SchedState.isDirty = true;
    toggleSaveButton();
    renderClassViewKeepScroll();
    window._draggedScheduleItem = null;
  }
}

function deleteGridEntryInDragMode(event, dayNo, periodNo) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  const idx = SchedState.entries.findIndex(e => 
    e.classroom === SchedState.classroom && 
    Number(e.day) === Number(dayNo) && 
    Number(e.period_no) === Number(periodNo)
  );
  if (idx >= 0) {
    SchedState.entries.splice(idx, 1);
    SchedState.isDirty = true;
    toggleSaveButton();
    renderClassViewKeepScroll();
    showToast('info', 'ลบคาบสอนออกแล้ว');
  }
}

function renderClassViewKeepScroll() {
  const palette = document.getElementById('subjectPaletteBox');
  const gridWrap = document.getElementById('schedGridWrapper');
  const palScroll = palette ? palette.scrollTop : 0;
  const gridScroll = gridWrap ? gridWrap.scrollLeft : 0;

  renderClassView();

  const newPalette = document.getElementById('subjectPaletteBox');
  const newGridWrap = document.getElementById('schedGridWrapper');
  if (newPalette) newPalette.scrollTop = palScroll;
  if (newGridWrap) newGridWrap.scrollLeft = gridScroll;
}

// Global dragend safeguard to clear any stuck hover states
if (typeof window !== 'undefined' && !window._schedDragEndBound) {
  window._schedDragEndBound = true;
  window.addEventListener('dragend', () => {
    document.body.classList.remove('is-dragging-schedule');
    window._draggedScheduleItem = null;
    if (window._draggedCardEl) {
      window._draggedCardEl.classList.remove('is-being-dragged');
      window._draggedCardEl = null;
    }
    document.querySelectorAll('.sched-cell.drag-over').forEach(el => {
      el._dragCounter = 0;
      el.classList.remove('drag-over');
    });
  });
}

function toggleSaveButton() {
  const btn = document.getElementById('btnSaveSchedule');
  if (btn) {
    btn.style.display = SchedState.isDirty && SchedState.dragDropMode ? '' : 'none';
  }
}

function saveClassScheduleBatch() {
  if (!SchedState.classroom) return;
  const myEntries = SchedState.entries.filter(e => e.classroom === SchedState.classroom && String(e.academic_year) === String(SchedState.academic_year) && String(e.semester) === String(SchedState.semester));
  
  showLoading('กำลังบันทึกตารางเรียนทั้งห้อง...');
  google.script.run
    .withSuccessHandler(res => {
      hideLoading();
      if (res.status === 'success') {
        SchedState.isDirty = false;
        toggleSaveButton();
        if (res.conflict_warnings && res.conflict_warnings.length > 0) {
          Swal.fire({
            icon: 'warning',
            title: 'บันทึกสำเร็จ แต่พบข้อควรระวัง',
            html: res.conflict_warnings.map(w => `<div style="font-size:13px; margin-bottom:6px;">⚠️ ${escapeHTML(w.message)}\x3c/div>`).join(''),
            confirmButtonText: 'รับทราบ'
          });
        } else {
          showToast('success', res.message);
        }
        loadSchedData(); // Load actual fresh data to sync IDs
      } else {
        Swal.fire({ icon:'error', title:'ผิดพลาด', text:res.message });
      }
    })
    .withFailureHandler(err => { hideLoading(); showToast('error', err.message||err); })
    .saveClassroomScheduleBatch(SchedState.classroom, SchedState.academic_year, SchedState.semester, myEntries, APP.token);
}

function onClassroomChange() {
  checkDirtyState(() => {
    SchedState.classroom = document.getElementById('schedClassroom').value;
    loadSchedData();
  });
}


/* ============================================================
 *  TAB 2 — รายครูผู้สอน
 * ============================================================ */
function renderTeacherView() {
  const area = document.getElementById('schedContent');
  if (!area) return;

  // Auto-detect teacher/personnel if not yet selected
  if (!SchedState.teacher_id && Array.isArray(SchedState.teachers) && APP.user) {
    const uName = (APP.user.name || '').trim();
    const uUser = (APP.user.username || '').toLowerCase().trim();
    const own = SchedState.teachers.find(t => {
      if (!t) return false;
      if (t.id && (t.id === APP.user.id || t.id === APP.user.personnel_id)) return true;
      if (t.personnel_id && String(t.personnel_id).toLowerCase().trim() === uUser) return true;
      if (t.name && uName && (t.name.trim() === uName || t.name.includes(uName) || uName.includes(t.name.trim()))) return true;
      if (APP.role === 'director' && (String(t.personnel_id).toLowerCase() === 'director' || (t.name && (t.name.includes('อธิการ') || t.name.includes('สุขศรี'))))) return true;
      if (APP.role === 'deputy' && (String(t.personnel_id).toLowerCase() === 'deputy' || (t.name && (t.name.includes('สันติ') || t.name.includes('อุดคำ'))))) return true;
      return false;
    });
    if (own) SchedState.teacher_id = own.id;
  }

  area.innerHTML = `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <div class="flex items-center gap-2 w-full sm:w-auto">
        <span class="text-sm font-semibold text-slate-600 whitespace-nowrap">ครู / ผู้สอน:\x3c/span>
        <select id="schedTeacher" class="sched-select flex-1 sm:flex-initial" onchange="onTeacherChange()" style="min-width:200px;">
          <option value="">-- เลือกครู / บุคลากรเพื่อดูรายบุคคล --\x3c/option>
          ${SchedState.teachers.map(t => {
            const roleBadge = t.position ? ` (${escapeHTML(t.position)})` : (t.department ? ` (${escapeHTML(t.department)})` : '');
            return `<option value="${t.id}" ${String(SchedState.teacher_id)===String(t.id)?'selected':''}>${escapeHTML(t.name)}${roleBadge}\x3c/option>`;
          }).join('')}
        \x3c/select>
      \x3c/div>
      <div class="flex-1">\x3c/div>
      <div class="flex items-center gap-2 w-full sm:w-auto justify-end">
        ${SchedState.teacher_id ? `
          <button class="btn btn-light flex-1 sm:flex-initial justify-center" onclick="printTeacherSchedule()">
            <i class='bx bx-printer'>\x3c/i> พิมพ์คนนี้
          \x3c/button>
        ` : ''}
        <button class="btn btn-light flex-1 sm:flex-initial justify-center" onclick="printAllTeacherSchedules()">
          <i class='bx bx-printer'>\x3c/i> พิมพ์ตารางครูทั้งหมด
        \x3c/button>
      \x3c/div>
    \x3c/div>

    <div id="teacherGridArea">
      ${SchedState.teacher_id ? buildScheduleGrid('teacher') : `
        <div class="empty-state">
          <i class='bx bxs-user-detail'>\x3c/i>
          เลือกครูเพื่อดูตารางสอนรายบุคคล หรือกดปุ่ม <b>"พิมพ์ตารางครูทั้งหมด"</b> ด้านบนเพื่อพิมพ์เอกสารของครูทุกคน
        \x3c/div>`}
    \x3c/div>
    ${schedLegend()}
  `;
}

function onTeacherChange() {
  SchedState.teacher_id = document.getElementById('schedTeacher').value;
  renderTeacherView();
}


/* ============================================================
 *  TAB 3 — ภาพรวมทุกห้อง
 * ============================================================ */
function renderAllView() {
  const area = document.getElementById('schedContent');
  if (!area) return;
  if (SchedState.classrooms.length === 0) {
    area.innerHTML = '<div class="empty-state"><i class="bx bx-info-circle">\x3c/i>ยังไม่มีห้องเรียน — เพิ่มนักเรียนก่อน\x3c/div>';
    return;
  }
  area.innerHTML = `
    <div class="mb-3 flex items-center gap-3">
      <div class="text-sm font-semibold text-slate-700">
        <i class='bx bxs-grid-alt text-primary' >\x3c/i> ภาพรวมตารางสอนทุกห้อง
      \x3c/div>
      <div class="flex-1">\x3c/div>
      <button class="btn btn-blue" onclick="exportAllWorkload()">
        <i class='bx bx-download'>\x3c/i> Export ภาระงานครู
      \x3c/button>
    \x3c/div>
    ${buildAllView()}
    ${schedLegend()}
  `;
}

function buildAllView() {
  const periods = SchedState.periods.filter(p => !p.is_break && !p.is_homeroom);
  if (periods.length === 0) return '<div class="empty-state">ยังไม่มีคาบเรียน\x3c/div>';

  const rows = SchedState.classrooms.map(cls => {
    const cells = DAYS.map(d => {
      const dayEntries = SchedState.entries.filter(e => e.classroom === cls && e.day === d.no && !SchedState.periods.find(p=>p.no===e.period_no&&p.is_break));
      const count = dayEntries.length;
      const subjects = [...new Set(dayEntries.map(e => e.subject_group).filter(Boolean))];
      return `
        <td style="text-align:center; padding:6px 4px;">
          <div style="font-size:12px; font-weight:700; color:${count>0?'#3730A3':'#94A3B8'};">${count > 0 ? count+'คาบ' : '—'}\x3c/div>
          <div style="font-size:10px; color:#64748B; line-height:1.3;">${subjects.slice(0,2).join(', ')}\x3c/div>
        \x3c/td>`;
    });
    return `
      <tr class="border-b border-slate-100 hover:bg-slate-50">
        <td style="padding:8px 12px; font-weight:700; color:#0F172A; white-space:nowrap; width:80px;">
          <button onclick="SchedState.classroom='${cls}'; SchedState.tab='class'; document.getElementById('stab_class').click();"
                  style="color:#4F46E5; background:none; border:none; cursor:pointer; font-family:inherit; font-weight:700; font-size:13px; text-decoration:underline;">
            ${escapeHTML(cls)}
          \x3c/button>
        \x3c/td>
        ${cells.join('')}
        <td style="text-align:center; padding:6px; font-weight:700; font-size:12px; color:#3730A3;">
          ${SchedState.entries.filter(e => e.classroom === cls && !SchedState.periods.find(p=>p.no===e.period_no&&p.is_break)).length}
        \x3c/td>
      \x3c/tr>`;
  });

  return `
    <div style="overflow-x:auto;">
      <table class="min-w-full" style="border-collapse:collapse; font-size:13px;">
        <thead>
          <tr style="background:#3730A3; color:white;">
            <th style="padding:10px 12px; text-align:left; border-radius:8px 0 0 0;">ห้องเรียน\x3c/th>
            ${DAYS.map(d => `<th style="padding:10px 12px; text-align:center;">${d.label}\x3c/th>`).join('')}
            <th style="padding:10px 12px; text-align:center; border-radius:0 8px 0 0;">รวม\x3c/th>
          \x3c/tr>
        \x3c/thead>
        <tbody>${rows.join('')}\x3c/tbody>
      \x3c/table>
    \x3c/div>
  `;
}


/* ============================================================
 *  GRID BUILDER — ใช้ร่วมกัน (class + teacher view)
 * ============================================================ */
function isEntryForTeacher(entry, teacherId) {
  if (!entry || !teacherId) return false;
  const targetId = String(teacherId).trim();
  const tIds = Array.isArray(entry.teacher_id)
    ? entry.teacher_id.map(s => String(s).trim())
    : String(entry.teacher_id || '').split(',').map(s => s.trim()).filter(Boolean);

  if (tIds.includes(targetId)) return true;

  // Fallback matching by personnel_id or name if teacher object exists
  const currentTeacherObj = (SchedState.teachers || []).find(t => String(t.id) === targetId);
  if (currentTeacherObj) {
    if (currentTeacherObj.personnel_id && tIds.includes(String(currentTeacherObj.personnel_id).trim())) return true;
    if (entry.teacher_name && currentTeacherObj.name && String(entry.teacher_name).includes(currentTeacherObj.name)) return true;
  }

  // Fallback: ถ้าวิชานี้ในตารางผูกกับครูคนนี้ในระบบวิชาการ
  if (entry.subject_id && Array.isArray(SchedState.subjects)) {
    const sub = SchedState.subjects.find(s => String(s.id) === String(entry.subject_id));
    if (sub && sub.teacher_id) {
      const subTIds = String(sub.teacher_id).split(',').map(s => s.trim()).filter(Boolean);
      if (subTIds.includes(targetId)) return true;
    }
  }

  return false;
}

function setSchedMobileDay(dayNo, view) {
  SchedState.mobileDay = Number(dayNo);
  if (view === 'class') renderClassView();
  else if (view === 'teacher') renderTeacherView();
  else renderSchedTab();
}
window.setSchedMobileDay = setSchedMobileDay;

function toggleSchedMobileMode(view) {
  SchedState.forceTable = !SchedState.forceTable;
  if (view === 'class') renderClassView();
  else if (view === 'teacher') renderTeacherView();
  else renderSchedTab();
}
window.toggleSchedMobileMode = toggleSchedMobileMode;

function buildScheduleGrid(view) {
  const periods = SchedState.periods;
  if (!periods || periods.length === 0) {
    return '<div class="empty-state"><i class="bx bxs-time-five">\x3c/i>ยังไม่ได้ตั้งค่าคาบเรียน — ไปที่แท็บ "ตั้งค่าคาบเรียน" ก่อน\x3c/div>';
  }

  // สร้าง Map: day → period_no → entry list
  const grid = {};
  DAYS.forEach(d => { grid[d.no] = {}; });

  const filtered = view === 'class'
    ? SchedState.entries.filter(e => e.classroom === SchedState.classroom)
    : SchedState.entries.filter(e => isEntryForTeacher(e, SchedState.teacher_id));

  filtered.forEach(e => {
    if (grid[e.day]) {
      if (!grid[e.day][e.period_no]) grid[e.day][e.period_no] = [];
      grid[e.day][e.period_no].push(e);
    }
  });

  // Header row (Periods)
  const headerCells = periods.map(p => `
    <th style="min-width:90px; text-align:center;">
      <div class="font-bold" style="font-size:12px;">${p.label}\x3c/div>
      <div style="font-size:10px; opacity:0.8; font-weight:normal;">${p.start}-${p.end}\x3c/div>
    \x3c/th>`).join('');

  // Body rows (Days)
  const bodyRows = DAYS.map(d => {
    const cells = periods.map(p => {
      if (p.is_break) {
        return `<td style="background:#F8FAFC; border-left:1px dashed #E2E8F0; border-right:1px dashed #E2E8F0; text-align:center; color:#94A3B8; font-size:11px; vertical-align:middle; width:40px;">\x3c/td>`;
      }

      const entryList = grid[d.no][p.no] || [];
      const isEmpty = entryList.length === 0;
      const canEdit = ['admin', 'director', 'deputy', 'staff'].includes(APP.role);
      const isDragMode = view === 'class' && SchedState.dragDropMode && canEdit;
      
      const dropHandlers = isDragMode 
        ? `ondragenter="onDragEnterGrid(event)" ondragover="onDragOverGrid(event)" ondragleave="onDragLeaveGrid(event)" ondrop="onDropGrid(event, ${d.no}, ${p.no})"` 
        : '';
      
      const clickHandlerEmpty = (!isDragMode && canEdit) ? `onclick="openEntryForm(${d.no},${p.no}, '${view}')"` : '';
      const clickHandlerFilled = (!isDragMode && canEdit) ? `onclick="openEntryForm(${d.no},${p.no}, '${view}')"` : '';
        
      if (isEmpty) {
        return `
          <td class="sched-cell empty ${isDragMode ? 'in-drag-mode' : ''}" ${clickHandlerEmpty} ${dropHandlers}>
            ${isDragMode 
              ? `<div class="add-hint drag-hint"><i class='bx bx-plus-circle'>\x3c/i><span class="text-[10px] mt-0.5 font-sans font-medium text-slate-400">วางที่นี่\x3c/span>\x3c/div>`
              : (canEdit ? `<div class="add-hint"><i class='bx bx-plus'>\x3c/i>\x3c/div>` : '')
            }
          \x3c/td>`;
      }
      
      const cardsHtml = entryList.map(e => {
        const subDisplay = (e.subject_code ? `<span class="text-[10px] opacity-70 block">${escapeHTML(e.subject_code)}\x3c/span>` : '') + 
                           escapeHTML(e.subject_name || e.activity_label || '');
        const actBadge = (e.subject_name && e.activity_label && e.activity_label !== e.subject_name)
          ? `<div class="text-[9.5px] opacity-85 text-indigo-700 font-normal leading-tight">(${escapeHTML(e.activity_label)})\x3c/div>`
          : '';
        const teacherDisplay = escapeHTML(e.teacher_short || e.teacher_name || '');

        const cellContent = view === 'class'
          ? `<div class="entry-subject">${subDisplay}${actBadge}\x3c/div>
             ${teacherDisplay ? `<div class="entry-teacher">${teacherDisplay}\x3c/div>` : ''}
             ${e.room_name ? `<div class="entry-room"><i class='bx bx-door-open'>\x3c/i>${escapeHTML(e.room_name)}\x3c/div>` : ''}`
          : `<div class="entry-subject">${subDisplay}${actBadge}\x3c/div>
             ${e.classroom && e.classroom !== 'กิจกรรม' ? `<div class="entry-teacher font-semibold">${escapeHTML(e.classroom)}\x3c/div>` : (e.classroom === 'กิจกรรม' ? `<div class="entry-teacher text-slate-400" style="font-size:10px;">กิจกรรม\x3c/div>` : '')}
             ${teacherDisplay && String(e.teacher_id || '').includes(',') ? `<div class="entry-coteachers" style="font-size:9.5px; color:#4F46E5; margin-top:2px; line-height:1.2;" title="ครูผู้สอนร่วม: ${escapeHTML(e.teacher_name || '')}"><i class='bx bxs-group' style="font-size:10px; margin-right:2px;">\x3c/i>${teacherDisplay}\x3c/div>` : ''}
             ${e.room_name ? `<div class="entry-room"><i class='bx bx-door-open'>\x3c/i>${escapeHTML(e.room_name)}\x3c/div>` : ''}`;

        const dragCardAttrs = isDragMode
          ? `draggable="true" ondragstart="onDragGridEntryStart(event, ${d.no}, ${p.no})" ondragend="onDragEndSchedule(event)" ondblclick="openEntryForm(${d.no},${p.no}, '${view}')" title="ลากเพื่อย้าย/สลับ หรือดับเบิ้ลคลิกเพื่อแก้ไข"`
          : '';

        const delBtnHtml = isDragMode
          ? `<button type="button" class="btn-card-del" title="ลบวิชานี้ออกจากคาบ" onclick="deleteGridEntryInDragMode(event, ${d.no}, ${p.no})"><i class='bx bx-x'>\x3c/i>\x3c/button>`
          : '';

        return `
          <div class="entry-card ${isDragMode ? 'is-draggable' : ''}" ${dragCardAttrs} style="border-color:${e.color}; background:${e.color}18; margin-bottom:${entryList.length > 1 ? '3px' : '0'};">
            <div class="entry-bar" style="background:${e.color};">\x3c/div>
            <div class="entry-body">
              ${delBtnHtml}
              ${cellContent}
            \x3c/div>
          \x3c/div>`;
      }).join('');

      return `
        <td class="sched-cell filled ${isDragMode ? 'in-drag-mode' : ''}" ${clickHandlerFilled} ${dropHandlers}>
          ${cardsHtml}
        \x3c/td>`;
    }).join('');

    return `
      <tr class="sched-row" style="height:72px;">
        <td class="period-label" style="text-align:center;">
          <div style="font-size:13px; font-weight:700;">${d.label}\x3c/div>
        \x3c/td>
        ${cells}
      \x3c/tr>`;
  }).join('');

  // Default mobile day to current day of week (1=Mon ... 5=Fri)
  if (!SchedState.mobileDay) {
    const dow = new Date().getDay();
    SchedState.mobileDay = (dow >= 1 && dow <= 5) ? dow : 1;
  }
  const curMobileDay = SchedState.mobileDay || 1;
  const curDayObj = DAYS.find(d => d.no === curMobileDay) || DAYS[0];

  // Mobile cards for the selected day
  const mobileCardsHtml = periods.map(p => {
    if (p.is_break) {
      return `
        <div class="sched-mobile-card break flex items-center justify-between p-3 rounded-xl bg-slate-100/90 border border-dashed border-slate-300 text-slate-500 mb-2">
          <div class="flex items-center gap-2">
            <i class='bx bx-coffee text-base text-amber-600'>\x3c/i>
            <span class="text-xs font-bold">${escapeHTML(p.label)}\x3c/span>
          </div>
          <span class="text-[11px] font-mono opacity-80">${p.start} - ${p.end}\x3c/span>
        </div>`;
    }

    const entryList = (grid[curMobileDay] && grid[curMobileDay][p.no]) || [];
    const isEmpty = entryList.length === 0;
    const canEdit = ['admin', 'director', 'deputy', 'staff'].includes(APP.role);

    if (isEmpty) {
      const clickHandlerEmpty = canEdit ? `onclick="openEntryForm(${curMobileDay}, ${p.no}, '${view}')"` : '';
      return `
        <div class="sched-mobile-card empty p-3 rounded-xl border border-dashed border-slate-200 bg-white mb-2 flex items-center justify-between ${canEdit ? 'cursor-pointer hover:border-indigo-400' : ''}" ${clickHandlerEmpty}>
          <div class="flex items-center gap-2">
            <span class="w-6 h-6 rounded-md bg-slate-100 text-slate-500 flex items-center justify-center text-xs font-bold">${p.no}\x3c/span>
            <span class="text-xs text-slate-400">คาบว่าง (ไม่มีการเรียนการสอน)\x3c/span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-mono text-slate-400">${p.start} - ${p.end}\x3c/span>
            ${canEdit ? `<i class='bx bx-plus text-indigo-500 text-base'>\x3c/i>` : ''}
          </div>
        </div>`;
    }

    return entryList.map(e => {
      const clickHandlerFilled = canEdit ? `onclick="openEntryForm(${curMobileDay}, ${p.no}, '${view}')"` : '';
      const subjectTitle = (e.subject_code ? `${e.subject_code} ` : '') + (e.subject_name || e.activity_label || '');
      const teacherInfo = (e.teacher_short || e.teacher_name || '');
      const isCoTaught = teacherInfo && String(e.teacher_id || '').includes(',');

      return `
        <div class="sched-mobile-card filled p-3 rounded-xl border mb-2 shadow-2xs relative overflow-hidden transition-all ${canEdit ? 'cursor-pointer' : ''}"
             style="border-color:${e.color}40; background:${e.color}0D; border-left:4px solid ${e.color};" ${clickHandlerFilled}>
          <div class="flex items-start justify-between gap-2 mb-1">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-bold text-white shrink-0" style="background:${e.color};">คาบ ${p.no}\x3c/span>
              <h4 class="text-xs sm:text-sm font-bold text-slate-900 truncate">${escapeHTML(subjectTitle)}\x3c/h4>
            </div>
            <span class="text-[11px] font-mono text-slate-500 shrink-0 font-semibold">${p.start} - ${p.end}\x3c/span>
          </div>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1.5">
            ${view === 'class'
              ? (teacherInfo ? `<span class="flex items-center gap-1"><i class='bx bx-user text-indigo-500'>\x3c/i> ${escapeHTML(teacherInfo)}\x3c/span>` : '')
              : (e.classroom && e.classroom !== 'กิจกรรม' ? `<span class="flex items-center gap-1 font-semibold text-slate-800"><i class='bx bxs-school text-indigo-500'>\x3c/i> ชั้น ${escapeHTML(e.classroom)}\x3c/span>` : '')
            }
            ${view === 'teacher' && isCoTaught
              ? `<span class="flex items-center gap-1 text-indigo-600 font-medium"><i class='bx bxs-group'>\x3c/i> ผู้สอนร่วม: ${escapeHTML(teacherInfo)}\x3c/span>`
              : ''
            }
            ${e.room_name ? `<span class="flex items-center gap-1 text-slate-500"><i class='bx bx-door-open text-emerald-600'>\x3c/i> ${escapeHTML(e.room_name)}\x3c/span>` : ''}
          </div>
        </div>`;
    }).join('');
  }).join('');

  const showMobileCards = !SchedState.forceTable;

  return `
    <!-- Mobile Day Selector & Mode Toggle (Visible on screens < 640px) -->
    <div class="sm:hidden mb-3">
      <div class="flex items-center justify-between gap-2 mb-2">
        <span class="text-xs font-bold text-slate-700 flex items-center gap-1">
          <i class='bx bx-calendar text-indigo-600 text-sm'>\x3c/i>
          <span>${showMobileCards ? `ตารางวัน${curDayObj.label}` : 'ตารางรวมรายสัปดาห์'}\x3c/span>
        </span>
        <button type="button" class="btn btn-sm btn-light py-1 px-2.5 text-xs text-indigo-600 font-bold border border-indigo-200 rounded-lg flex items-center gap-1"
                onclick="toggleSchedMobileMode('${view}')">
          <i class='bx ${showMobileCards ? 'bx-grid-alt' : 'bx-list-ul'}'>\x3c/i>
          <span>${showMobileCards ? 'ดูตารางรวม' : 'ดูรายวัน'}\x3c/span>
        </button>
      </div>

      ${showMobileCards ? `
        <div class="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar mb-3">
          ${DAYS.map(d => `
            <button type="button" class="flex-1 min-w-[54px] py-1.5 px-2 rounded-lg text-xs font-bold transition-all text-center ${curMobileDay === d.no ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'}"
                    onclick="setSchedMobileDay(${d.no}, '${view}')">
              ${d.label}
            \x3c/button>
          `).join('')}
        </div>
      ` : ''}
    </div>

    <!-- Mobile Vertical Cards View (Mobile only, when showMobileCards is true) -->
    ${showMobileCards ? `
      <div class="sm:hidden sched-mobile-view mb-4">
        ${mobileCardsHtml}
      </div>
    ` : ''}

    <!-- Desktop / Full Table View -->
    <div class="${showMobileCards ? 'hidden sm:block' : 'block'}" style="overflow-x:auto;">
      <table class="sched-grid">
        <thead>
          <tr class="sched-header-row">
            <th class="period-label-header">คาบ / เวลา\x3c/th>
            ${headerCells}
          \x3c/tr>
        \x3c/thead>
        <tbody>${bodyRows}\x3c/tbody>
      \x3c/table>
    \x3c/div>

    <style>
      .sched-grid {
        width:100%; min-width:850px; border-collapse:separate; border-spacing:3px;
        table-layout:fixed;
      }
      .sched-header-row th {
        background:#3730A3; color:white; padding:10px 8px;
        border-radius:8px; font-size:13px;
      }
      .period-label-header { width:80px; font-size:11px; }
      .period-label {
        width:80px; background:#3730A3; color:white; padding:6px 8px;
        border:1px solid #3730A3; border-radius:8px;
        vertical-align:middle; text-align:center;
      }
      .break-row td { height:36px; }

      .sched-cell {
        border:2px dashed #E2E8F0; border-radius:10px; padding:4px;
        vertical-align:top; min-height:72px; cursor:pointer; transition:all .12s;
        position:relative;
      }
      .sched-cell.empty:hover {
        border-color:#4F46E5; background:#FAF0F2;
      }
      .sched-cell.filled { border:none; padding:0; }
      .sched-cell.filled:hover { transform:translateY(-1px); filter:brightness(.96); }

      .add-hint {
        position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
        color:#CBD5E1; font-size:22px; transition:color .12s;
      }
      .sched-cell.empty:hover .add-hint { color:#4F46E5; }

      .entry-card {
        border:2px solid; border-radius:8px; overflow:hidden;
        min-height:70px; display:flex; position:relative;
        cursor:pointer; height:100%;
      }
      .entry-bar { width:4px; flex-shrink:0; }
      .entry-body { flex:1; padding:5px 6px; }
      .entry-subject { font-size:11px; font-weight:700; color:#0F172A; line-height:1.3; }
      .entry-teacher { font-size:10px; color:#475569; margin-top:2px; line-height:1.3; }
      .entry-room    { font-size:9px;  color:#94A3B8;  margin-top:1px; display:flex; align-items:center; gap:2px; }

      .sched-row:hover .sched-cell.empty { border-color:#CBD5E1; }
      .sched-cell.empty.in-drag-mode { border:2px dashed #CBD5E1; background:#F8FAFC; }
      .sched-cell.empty.in-drag-mode:hover { border-color:#6366F1; background:#EEF2FF; }
      .sched-cell.drag-over {
        background:#EEF2FF !important;
        border:2px dashed #4F46E5 !important;
        box-shadow:inset 0 0 0 2px rgba(79, 70, 229, 0.25) !important;
      }
      body.is-dragging-schedule .sched-cell * {
        pointer-events: none !important;
      }
      .sched-cell.in-drag-mode .entry-body {
        padding-right: 22px;
      }
      .entry-card.is-draggable {
        cursor: grab;
        user-select: none;
      }
      .entry-card.is-draggable:active {
        cursor: grabbing;
      }
      .entry-card.is-being-dragged {
        opacity: 0.45;
        transform: scale(0.96);
      }
      .drag-hint {
        display:flex; flex-direction:column; align-items:center; justify-content:center;
        height:100%; color:#94A3B8; font-size:16px; user-select:none;
      }
      .drag-hint span {
        font-size:10px; color:#94A3B8; margin-top:2px; font-weight:500;
      }
      .sched-cell.empty.in-drag-mode:hover .drag-hint,
      .sched-cell.empty.in-drag-mode:hover .drag-hint span {
        color:#4F46E5;
      }
      .btn-card-del {
        position:absolute; top:3px; right:3px;
        width:18px; height:18px; border-radius:50%;
        background:rgba(239, 68, 68, 0.85); color:#fff;
        border:none; display:flex; align-items:center; justify-content:center;
        font-size:12px; line-height:1; cursor:pointer; z-index:10;
        opacity:0.8; transition:all .15s ease; padding:0;
      }
      .btn-card-del:hover {
        opacity:1; background:#DC2626; transform:scale(1.15);
      }
    \x3c/style>
  `;
}

function schedLegend() {
  return `
    <div class="flex flex-wrap gap-3 mt-4 pt-3 border-t border-slate-100 text-xs">
      ${Object.keys(SUBJECT_COLORS).map(k => `
        <div class="flex items-center gap-2">
          <span style="width:12px;height:12px;border-radius:3px;background:${SUBJECT_COLORS[k]};flex-shrink:0;">\x3c/span>
          <span class="text-slate-600">${k}\x3c/span>
        \x3c/div>
      `).join('')}
    \x3c/div>
  `;
}


/* ============================================================
 *  ENTRY FORM — เพิ่ม/แก้ไขคาบสอน
 * ============================================================ */
function openEntryForm(day, periodNo, viewType = 'class') {
  if (viewType === 'class' && !SchedState.classroom) return showToast('warning', 'กรุณาเลือกชั้นเรียนก่อน');
  if (viewType === 'teacher' && !SchedState.teacher_id) return showToast('warning', 'กรุณาเลือกครูก่อน');

  const period = SchedState.periods.find(p => p.no === periodNo);
  
  let existing;
  if (viewType === 'class') {
    existing = SchedState.entries.find(e => e.classroom === SchedState.classroom && e.day === Number(day) && e.period_no === Number(periodNo));
  } else {
    // teacher view: หา entry แรกของครูคนนี้ในคาบนี้ (รองรับครูสอนร่วม / PLC หลายคน)
    existing = SchedState.entries.find(e => isEntryForTeacher(e, SchedState.teacher_id) && e.day === Number(day) && e.period_no === Number(periodNo));
  }
  
  const e = existing || {};
  const dayLabel = DAYS.find(d => d.no === Number(day)) || {};
  const isHomeroom = period && period.is_homeroom;

  const filterSubjectsForView = (allSubjects) => {
    if (!Array.isArray(allSubjects)) return [];
    if (viewType !== 'class') return allSubjects;
    const clsMatch = SchedState.classroom || '';
    const targetGrade = normalizeGradeLevel(clsMatch);
    let filtered = allSubjects.filter(s => {
      if (!s.grade_level) return true;
      const sGrade = normalizeGradeLevel(s.grade_level);
      if (sGrade === targetGrade || String(s.grade_level).trim() === clsMatch) return true;
      if (s.subject_type === 'activity' || s.subject_group === 'กิจกรรมพัฒนาผู้เรียน') return true;
      const gStr = String(s.grade_level).trim();
      if (gStr.includes('ทุก') || gStr.includes('รวม') || gStr.includes('กิจกรรม')) return true;
      if (['ม.1','ม.2','ม.3'].includes(targetGrade) && (gStr.includes('ม.ต้น') || gStr.includes('1-3') || gStr.includes('1-ม.3'))) return true;
      if (['ม.4','ม.5','ม.6'].includes(targetGrade) && (gStr.includes('ม.ปลาย') || gStr.includes('4-6') || gStr.includes('4-ม.6'))) return true;
      return false;
    });
    return filtered.length > 0 ? filtered : allSubjects;
  };

  if (SchedState.subjects && SchedState.subjects.length > 0) {
    showEntryForm(day, periodNo, period, dayLabel, e, filterSubjectsForView(SchedState.subjects), isHomeroom, viewType);
  } else {
    google.script.run
      .withSuccessHandler(res => {
        const allSubjects = (res && res.status === 'success') ? (res.data || []) : [];
        SchedState.subjects = allSubjects;
        showEntryForm(day, periodNo, period, dayLabel, e, filterSubjectsForView(allSubjects), isHomeroom, viewType);
      })
      .withFailureHandler(() => showEntryForm(day, periodNo, period, dayLabel, e, [], isHomeroom, viewType))
      .getSubjects({ per_page: 1000, academic_year: SchedState.academic_year, all_subjects: true }, APP.token);
  }
}

function showEntryForm(day, periodNo, period, dayLabel, e, subjects, isHomeroom, viewType) {
  const isEdit = !!e.id;
  const periodLabel = period ? (period.label + ' (' + period.start + '–' + period.end + ')') : 'คาบ ' + periodNo;

  // ถ้าเพิ่มจาก teacher view ให้เลือกครูตัวเองเป็น default
  let defaultTeacherIds = e.teacher_id ? String(e.teacher_id).split(',').map(s=>s.trim()).filter(Boolean) : [];
  if (!isEdit && viewType === 'teacher' && SchedState.teacher_id) {
    defaultTeacherIds = [SchedState.teacher_id];
  }

  const clsMatch = SchedState.classroom || '';
  const targetGrade = normalizeGradeLevel(clsMatch);

  // แยกกลุ่มวิชา: 1) วิชาประจำชั้น 2) กิจกรรมพัฒนาผู้เรียน/PLC/ชุมนุม 3) อื่นๆ
  const classSubjects = [];
  const activitySubjects = [];
  const otherSubjects = [];

  (subjects || []).forEach(s => {
    const isAct = (s.subject_type === 'activity') || 
                  (s.subject_group === 'กิจกรรมพัฒนาผู้เรียน') || 
                  (s.subject_name && (s.subject_name.includes('กิจกรรม') || s.subject_name.includes('ชุมนุม') || s.subject_name.includes('ลูกเสือ') || s.subject_name.includes('แนะแนว') || s.subject_name.toUpperCase().includes('PLC')));
    const sGrade = normalizeGradeLevel(s.grade_level);
    const isGradeMatch = sGrade === targetGrade || String(s.grade_level || '').trim() === clsMatch;

    if (isAct) {
      activitySubjects.push(s);
    } else if (isGradeMatch) {
      classSubjects.push(s);
    } else {
      otherSubjects.push(s);
    }
  });

  const renderSubjectOpt = s => {
    const tInfo = s.teacher_name ? ` (ครู: ${escapeHTML(s.teacher_name)})` : '';
    const gInfo = s.grade_level ? ` · ${escapeHTML(s.grade_level)}` : '';
    const isSel = (e.subject_id === s.id) || (!e.subject_id && e.activity_label && s.subject_name && s.subject_name.trim().toLowerCase() === e.activity_label.trim().toLowerCase());
    return `<option value="${s.id}"
                    data-color="${SUBJECT_COLORS[s.subject_group]||'#64748B'}"
                    data-group="${escapeHTML(s.subject_group||'')}"
                    data-teachers="${escapeHTML(s.teacher_id||'')}"
                    data-name="${escapeHTML(s.subject_name||'')}"
                    ${isSel ? 'selected' : ''}>
              ${escapeHTML(s.subject_code ? s.subject_code + ' ' : '')}${escapeHTML(s.subject_name || '')}${tInfo}${gInfo}
            \x3c/option>`;
  };

  const activityPresets = Array.from(new Set([
    'กิจกรรมแนะแนว', 'กิจกรรมลูกเสือ-เนตรนารี', 'กิจกรรมชุมนุม', 'กิจกรรมเพื่อสังคมและสาธารณประโยชน์', 'PLC ชุมชนแห่งการเรียนรู้ทางวิชาชีพ', 'กิจกรรมโฮมรูม',
    ...activitySubjects.map(s => s.subject_name).filter(Boolean)
  ]));

  Swal.fire({
    title: (isEdit ? 'แก้ไข' : 'เพิ่ม') + ' — วัน' + dayLabel.label + ' ' + periodLabel,
    width: 640,
    showCancelButton: true,
    confirmButtonText: '<i class="bx bx-save">\x3c/i> บันทึก',
    cancelButtonText : 'ยกเลิก',
    showDenyButton   : isEdit,
    denyButtonText   : '<i class="bx bx-trash">\x3c/i> ลบคาบนี้',
    denyButtonColor  : '#DC2626',
    html: `
      <div style="text-align:left; font-size:14px;">

        ${isHomeroom ? `
          <div class="mb-3 p-3 rounded-lg" style="background:#FAF0F2;border:1px solid #BFDBFE;">
            <div class="text-xs font-semibold text-blue-700">คาบกิจกรรมหน้าเสาธง / โฮมรูม\x3c/div>
            <div class="text-xs text-slate-600 mt-1">กรอกชื่อกิจกรรมในช่อง "กิจกรรม" หรือเลือกวิชา\x3c/div>
          \x3c/div>
        ` : ''}

        <div class="grid grid-cols-12 gap-2">
          ${viewType === 'teacher' ? `
            <div class="col-span-12">
              <label class="form-label">ผู้เรียน / ชั้นเรียน <span class="text-xs text-slate-400">(เว้นว่างได้ ถ้าเป็นกิจกรรมส่วนตัว)\x3c/span>\x3c/label>
              <input type="text" id="ef_classroom_custom" class="form-input" placeholder="เช่น ม.1/1 หรือ ชุมนุม" value="${escapeHTML(e.classroom && e.classroom !== 'กิจกรรม' ? e.classroom : '')}">
            \x3c/div>
          ` : ''}

          <div class="col-span-12">
            <label class="form-label">รายวิชา / กิจกรรมที่มีครูผู้สอน <span class="text-xs text-slate-400">(เลือกวิชาหรือกิจกรรมที่ลงทะเบียนไว้)\x3c/span>\x3c/label>
            <select id="ef_subject_id" class="form-input" onchange="onSubjectSelect()">
              <option value="">— ไม่มีวิชา / กิจกรรมที่กำหนดเอง —\x3c/option>
              ${classSubjects.length > 0 ? `
                <optgroup label="📚 รายวิชาประจำชั้น ${escapeHTML(targetGrade || clsMatch)}">
                  ${classSubjects.map(renderSubjectOpt).join('')}
                \x3c/optgroup>
              ` : ''}
              ${activitySubjects.length > 0 ? `
                <optgroup label="🎯 กิจกรรมพัฒนาผู้เรียน / PLC / ชุมนุม / กิจกรรมเฉพาะครู">
                  ${activitySubjects.map(renderSubjectOpt).join('')}
                \x3c/optgroup>
              ` : ''}
              ${otherSubjects.length > 0 ? `
                <optgroup label="📖 รายวิชาอื่นๆ ทั้งหมด">
                  ${otherSubjects.map(renderSubjectOpt).join('')}
                \x3c/optgroup>
              ` : ''}
            \x3c/select>
          \x3c/div>

          <div class="col-span-12">
            <label class="form-label">ชื่อกิจกรรม / ป้ายกำกับคาบ <span class="text-xs text-slate-400">(พิมพ์ชื่อ เช่น แนะแนว, ชุมนุม, PLC หรือปล่อยว่างถ้าเลือกวิชาแล้ว)\x3c/span>\x3c/label>
            <input type="text" id="ef_activity_label" class="form-input"
                   placeholder="เช่น กิจกรรมแนะแนว, ชุมนุม, PLC, โฮมรูม"
                   value="${escapeHTML(e.activity_label||'')}"
                   list="sched_activity_presets"
                   oninput="onActivityInput()">
            <datalist id="sched_activity_presets">
              ${activityPresets.map(p => `<option value="${escapeHTML(p)}">\x3c/option>`).join('')}
            \x3c/datalist>
            <div id="ef_activity_hint" class="text-[11px] text-slate-500 mt-1">\x3c/div>
          \x3c/div>

          <div class="col-span-12">
            <label class="form-label">ครูผู้สอน / ผู้รับผิดชอบ <span class="text-xs text-slate-400">(เลือกได้หลายคน หรือเว้นว่างได้)\x3c/span>\x3c/label>
            <input type="text" id="ef_teacher_search" class="form-input" style="margin-bottom:5px; font-size:12px; padding:4px 8px;" placeholder="ค้นหาชื่อ, ตำแหน่ง หรือฝ่าย..." onkeyup="
              const q = this.value.toLowerCase();
              document.querySelectorAll('.tc-item').forEach(el => {
                if(el.innerText.toLowerCase().includes(q)) el.style.display='block'; else el.style.display='none';
              });
            ">
            <div style="max-height:120px; overflow-y:auto; border:1.5px solid #E2E8F0; border-radius:8px; padding:5px; background:#F8FAFC;">
              ${SchedState.teachers.map(t => {
                const selected = defaultTeacherIds.includes(t.id) ? 'checked' : '';
                const roleBadge = t.position ? ` (${escapeHTML(t.position)})` : (t.department ? ` (${escapeHTML(t.department)})` : '');
                return `<label class="tc-item" style="display:block; font-size:12px; margin-bottom:3px; cursor:pointer; padding:2px;">
                  <input type="checkbox" name="ef_teacher_ids" value="${t.id}" ${selected}> ${escapeHTML(t.name)}${roleBadge}
                \x3c/label>`;
              }).join('')}
            \x3c/div>
          \x3c/div>

          <div class="col-span-8">
            <label class="form-label">ห้องที่ใช้สอน <span class="text-xs text-slate-400">(ถ้าไม่ใช่ห้องเรียนปกติ)\x3c/span>\x3c/label>
            <select id="ef_room_id" class="form-input">
              <option value="">— ห้องเรียนปกติ —\x3c/option>
              ${SchedState.rooms.map(r => `<option value="${r.id}" ${e.room_id===r.id?'selected':''}>${escapeHTML(r.name)} ${r.building?`(${escapeHTML(r.building)})`:''}\x3c/option>`).join('')}
            \x3c/select>
          \x3c/div>

          <div class="col-span-4">
            <label class="form-label">สีการ์ด\x3c/label>
            <div class="flex gap-2 mt-1 flex-wrap">
              ${Object.values(SUBJECT_COLORS).map(c => `
                <button type="button" class="color-dot" data-color="${c}"
                        style="width:28px;height:28px;border-radius:50%;background:${c};border:3px solid ${e.color===c?'#0F172A':'transparent'};"
                        onclick="selectSchedColor('${c}')">\x3c/button>
              `).join('')}
              <input type="hidden" id="ef_color" value="${e.color||'#4F46E5'}">
            \x3c/div>
          \x3c/div>

          <div class="col-span-12">
            <label class="form-label">หมายเหตุ\x3c/label>
            <input type="text" id="ef_note" class="form-input" value="${escapeHTML(e.note||'')}">
          \x3c/div>
        \x3c/div>
      \x3c/div>
      <style>
        .form-label { display:block; font-size:12px; font-weight:600; color:#475569; margin-bottom:3px; }
        .form-input { width:100%; padding:7px 10px; border:1.5px solid #E2E8F0; border-radius:8px; font-family:inherit; font-size:13px; background:#F8FAFC; box-sizing:border-box; }
        .form-input:focus { outline:none; border-color:#4F46E5; background:white; }
        .color-dot { cursor:pointer; transition:transform .1s; border-width:3px !important; }
        .color-dot:hover { transform:scale(1.2); }
      \x3c/style>
    `,
    preConfirm: () => {
      const classInput = document.getElementById('ef_classroom_custom');
      let finalClassroom = SchedState.classroom;
      if (viewType === 'teacher') {
         finalClassroom = classInput && classInput.value.trim() !== '' ? classInput.value.trim() : 'กิจกรรม';
      }
      
      if (viewType === 'class' && !finalClassroom) {
        Swal.showValidationMessage('กรุณาระบุกลุ่มผู้เรียน / ชั้นเรียน');
        return false;
      }

      let subId = document.getElementById('ef_subject_id').value;
      const actLabel = (document.getElementById('ef_activity_label').value || '').trim();
      const checkedTeacherIds = Array.from(document.querySelectorAll('input[name="ef_teacher_ids"]:checked')).map(el => el.value);

      // Smart match: ถ้าไม่ได้เลือก subject_id แต่กรอกชื่อกิจกรรม ให้พยายามผูกกับรายวิชาที่มีครูคนนั้นๆ หรือวิชากิจกรรมในระบบ
      if (!subId && actLabel && Array.isArray(SchedState.subjects)) {
        let matchedSub = null;
        if (checkedTeacherIds.length > 0) {
          matchedSub = SchedState.subjects.find(s => {
            const sName = (s.subject_name || '').trim().toLowerCase();
            const tMatch = checkedTeacherIds.some(tid => String(s.teacher_id||'').includes(tid));
            return tMatch && (sName === actLabel.toLowerCase() || sName.includes(actLabel.toLowerCase()) || actLabel.toLowerCase().includes(sName));
          });
        }
        if (!matchedSub) {
          matchedSub = SchedState.subjects.find(s => {
            const sName = (s.subject_name || '').trim().toLowerCase();
            return sName === actLabel.toLowerCase();
          });
        }
        if (matchedSub) {
          subId = matchedSub.id;
        }
      }

      if (!subId && !actLabel) {
        Swal.showValidationMessage('กรุณาเลือกรายวิชา หรือระบุชื่อกิจกรรม');
        return false;
      }
      
      return {
        id            : e.id || '',
        classroom     : finalClassroom,
        day           : Number(day),
        period_no     : Number(periodNo),
        academic_year : SchedState.academic_year,
        semester      : SchedState.semester,
        subject_id    : subId,
        activity_label: actLabel,
        teacher_id    : checkedTeacherIds.join(','),
        room_id       : document.getElementById('ef_room_id').value,
        color         : document.getElementById('ef_color').value || '#4F46E5',
        note          : document.getElementById('ef_note').value
      };
    }
  }).then(r => {
    if (r.isDenied) {
      showLoading('กำลังลบ...');
      
      const targetClassroom = viewType === 'teacher' ? e.classroom : SchedState.classroom;
      
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          if (res.status === 'success') {
            showToast('success', 'ลบคาบสำเร็จ');
            SchedState.entries = SchedState.entries.filter(x => !(
              (e.id && x.id === e.id) ||
              (x.classroom === targetClassroom &&
               Number(x.day) === Number(day) &&
               Number(x.period_no) === Number(periodNo))
            ));
            
            if (viewType === 'class') renderClassView();
            else renderTeacherView();
            setTimeout(() => { loadSchedData(); }, 300);
          } else showToast('error', res.message);
        })
        .deleteScheduleEntry(targetClassroom, day, periodNo, SchedState.academic_year, SchedState.semester, APP.token);
      return;
    }
    if (!r.isConfirmed) return;

    showLoading('กำลังบันทึก...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        if (res.status !== 'success') return Swal.fire({ icon:'error', text:res.message });

        // แจ้งเตือน conflict
        if (res.conflict_warnings && res.conflict_warnings.length > 0) {
          Swal.fire({
            icon: 'warning',
            title: 'บันทึกแล้ว — แต่มีข้อควรระวัง',
            html: res.conflict_warnings.map(w => `<div style="font-size:13px; margin-bottom:6px;">⚠️ ${escapeHTML(w.message)}\x3c/div>`).join(''),
            confirmButtonText: 'รับทราบ'
          });
        } else {
          showToast('success', res.message || 'บันทึกตารางสอนสำเร็จ');
        }

        // อัพเดต local state ทันที พร้อมเสริมข้อมูลชื่อวิชาและชื่อครูให้ครบถ้วน 100%
        const targetClassroom = viewType === 'teacher' ? (r.value && r.value.classroom) : SchedState.classroom;
        
        if (res.data) {
          const sub = (SchedState.subjects || []).find(s => String(s.id) === String(res.data.subject_id)) || {};
          const tIds = res.data.teacher_id ? String(res.data.teacher_id).split(',').map(s=>s.trim()).filter(Boolean) : [];
          const tNames = [], tShorts = [];
          tIds.forEach(tid => {
            const t = (SchedState.teachers || []).find(x => String(x.id) === String(tid));
            if (t) {
              tNames.push(t.name);
              tShorts.push(t.first_name || t.name);
            }
          });
          const room = (SchedState.rooms || []).find(r => String(r.id) === String(res.data.room_id)) || {};
          
          const enrichedEntry = Object.assign({}, res.data, {
            subject_name  : sub.subject_name || res.data.subject_name || res.data.activity_label || '',
            subject_code  : sub.subject_code || res.data.subject_code || '',
            subject_group : sub.subject_group || res.data.subject_group || '',
            teacher_name  : tNames.length > 0 ? tNames.join(', ') : (res.data.teacher_name || sub.teacher_name || ''),
            teacher_short : tShorts.length > 0 ? tShorts.join(', ') : (res.data.teacher_short || sub.teacher_name || ''),
            room_name     : room.name || res.data.room_name || '',
            color         : res.data.color || SUBJECT_COLORS[sub.subject_group] || '#4F46E5'
          });

          const idx = SchedState.entries.findIndex(x =>
            (res.data.id && x.id === res.data.id) ||
            (x.classroom === targetClassroom &&
             Number(x.day) === Number(day) &&
             Number(x.period_no) === Number(periodNo))
          );
          if (idx >= 0) SchedState.entries[idx] = enrichedEntry;
          else          SchedState.entries.push(enrichedEntry);
        } else if (res.message === 'ลบคาบสำเร็จ') {
          SchedState.entries = SchedState.entries.filter(x => !(
            (e.id && x.id === e.id) ||
            (x.classroom === targetClassroom &&
             Number(x.day) === Number(day) &&
             Number(x.period_no) === Number(periodNo))
          ));
        }

        if (viewType === 'class') renderClassView();
        else renderTeacherView();

        // Background server sync to keep state fully updated
        setTimeout(() => {
          loadSchedData();
        }, 300);
      })
      .withFailureHandler(err => { hideLoading(); Swal.fire({ icon:'error', text:err.message||err }); })
      .saveScheduleEntry(r.value, APP.token);
  });
}

function onSubjectSelect() {
  const sel = document.getElementById('ef_subject_id');
  if (!sel) return;
  const opt = sel.options[sel.selectedIndex];
  if (!opt) return;
  const color = opt.dataset.color;
  if (color) {
    document.getElementById('ef_color').value = color;
    document.querySelectorAll('.color-dot').forEach(el => {
      el.style.borderColor = el.dataset.color === color ? '#0F172A' : 'transparent';
    });
  }
  const tIds = (opt.dataset.teachers || '').split(',').map(x => x.trim()).filter(Boolean);
  if (tIds.length > 0) {
    document.querySelectorAll('input[name="ef_teacher_ids"]').forEach(cb => {
      cb.checked = tIds.includes(cb.value);
    });
  }
  const actInput = document.getElementById('ef_activity_label');
  const actHint = document.getElementById('ef_activity_hint');
  if (sel.value) {
    if (actInput && opt.dataset.name) {
      if (opt.dataset.group === 'กิจกรรมพัฒนาผู้เรียน' || (opt.dataset.name && opt.dataset.name.includes('กิจกรรม'))) {
        if (!actInput.value) actInput.value = opt.dataset.name;
      }
    }
    if (actHint) actHint.innerHTML = `<span class="text-emerald-600 font-medium"><i class='bx bx-check-circle'>\x3c/i> บันทึกเป็นรายวิชา: ${escapeHTML(opt.dataset.name || '')}\x3c/span>`;
  } else {
    if (actHint) actHint.innerHTML = '';
  }
}
window.onSubjectSelect = onSubjectSelect;

function onActivityInput() {
  const actInput = document.getElementById('ef_activity_label');
  const sel = document.getElementById('ef_subject_id');
  const actHint = document.getElementById('ef_activity_hint');
  if (!actInput || !sel) return;

  const val = actInput.value.trim().toLowerCase();
  if (!val) {
    if (actHint) actHint.innerHTML = '';
    return;
  }

  // ค้นหารายวิชาในระบบที่ชื่อตรงกับที่พิมพ์
  const checkedTeacherIds = Array.from(document.querySelectorAll('input[name="ef_teacher_ids"]:checked')).map(el => el.value);
  let matched = null;

  if (checkedTeacherIds.length > 0 && Array.isArray(SchedState.subjects)) {
    matched = SchedState.subjects.find(s => {
      const sName = (s.subject_name || '').trim().toLowerCase();
      const tMatch = checkedTeacherIds.some(tid => String(s.teacher_id||'').includes(tid));
      return tMatch && (sName === val || sName.includes(val) || val.includes(sName));
    });
  }

  if (!matched && Array.isArray(SchedState.subjects)) {
    matched = SchedState.subjects.find(s => {
      const sName = (s.subject_name || '').trim().toLowerCase();
      return sName === val || sName.includes(val) || val.includes(sName);
    });
  }

  if (matched) {
    for (let i = 0; i < sel.options.length; i++) {
      if (sel.options[i].value === matched.id) {
        sel.selectedIndex = i;
        if (matched.subject_group && SUBJECT_COLORS[matched.subject_group]) {
          const color = SUBJECT_COLORS[matched.subject_group];
          document.getElementById('ef_color').value = color;
          document.querySelectorAll('.color-dot').forEach(el => {
            el.style.borderColor = el.dataset.color === color ? '#0F172A' : 'transparent';
          });
        }
        break;
      }
    }
    const tIds = (matched.teacher_id || '').split(',').map(x => x.trim()).filter(Boolean);
    if (tIds.length > 0) {
      document.querySelectorAll('input[name="ef_teacher_ids"]').forEach(cb => {
        if (tIds.includes(cb.value)) cb.checked = true;
      });
    }
    if (actHint) {
      actHint.innerHTML = `<span class="text-emerald-600 font-medium"><i class='bx bx-check-circle'>\x3c/i> ตรวจพบและเชื่อมโยงกับรายวิชา: <b>${escapeHTML(matched.subject_code ? matched.subject_code + ' ' : '')}${escapeHTML(matched.subject_name || '')}</b>\x3c/span>`;
    }
  } else {
    if (actHint) {
      actHint.innerHTML = `<span class="text-slate-400">บันทึกเป็นชื่อกิจกรรมเฉพาะคาบนี้\x3c/span>`;
    }
  }
}
window.onActivityInput = onActivityInput;

function selectSchedColor(color) {
  document.getElementById('ef_color').value = color;
  document.querySelectorAll('.color-dot').forEach(el => {
    el.style.borderColor = el.dataset.color === color ? '#0F172A' : 'transparent';
  });
}

function viewEntryDetail(id) {
  const e = SchedState.entries.find(x => x.id === id);
  if (!e) return;
  Swal.fire({
    title: (DAYS.find(d=>d.no===e.day)||{}).label || '',
    html: `
      <div style="text-align:left; font-size:14px;">
        <div style="background:${e.color}18;border-left:3px solid ${e.color};padding:10px 14px;border-radius:8px;margin-bottom:12px;">
          <div style="font-size:16px;font-weight:700;color:${e.color};">${escapeHTML(e.subject_name||e.activity_label||'-')}\x3c/div>
          <div style="font-size:12px;color:#64748B;">${escapeHTML(e.subject_group||'')}\x3c/div>
        \x3c/div>
        <div style="display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:13px;">
          <span class="text-slate-500">ห้องเรียน:\x3c/span> <span>${escapeHTML(e.classroom)}\x3c/span>
          <span class="text-slate-500">ครูผู้สอน:\x3c/span> <span>${escapeHTML(e.teacher_name||'-')}\x3c/span>
          ${e.room_name ? `<span class="text-slate-500">ห้องสอน:\x3c/span> <span>${escapeHTML(e.room_name)}\x3c/span>` : ''}
          <span class="text-slate-500">คาบที่:\x3c/span> <span>${e.period_no}\x3c/span>
          ${e.note ? `<span class="text-slate-500">หมายเหตุ:\x3c/span> <span>${escapeHTML(e.note)}\x3c/span>` : ''}
        \x3c/div>
      \x3c/div>
    `,
    showCloseButton: true,
    showConfirmButton: false
  });
}


/* ============================================================
 *  TAB 4 — ห้องสอน (Rooms)
 * ============================================================ */
function renderRoomsTab() {
  const area = document.getElementById('schedContent');
  if (!area) return;
  area.innerHTML = `
    <div class="flex items-center justify-between mb-3">
      <div class="text-sm font-semibold text-slate-700">
        <i class='bx bxs-door-open text-primary' >\x3c/i> ห้องเรียน / ห้องปฏิบัติการ
      \x3c/div>
      <button class="btn btn-blue" onclick="openRoomForm()">
        <i class='bx bx-plus'>\x3c/i> เพิ่มห้อง
      \x3c/button>
    \x3c/div>

    <div id="roomsTableArea">
      ${renderRoomsTable()}
    \x3c/div>
  `;
}

function renderRoomsTable() {
  if (SchedState.rooms.length === 0) {
    return '<div class="empty-state"><i class="bx bxs-door-open">\x3c/i>ยังไม่มีห้องสอน — กดเพิ่มห้องใหม่\x3c/div>';
  }
  const typeLabel = { classroom:'ห้องเรียน', lab:'ห้องปฏิบัติการ', special:'ห้องพิเศษ' };
  return `
    <div style="overflow-x:auto;">
      <table class="min-w-full text-sm">
        <thead>
          <tr class="bg-slate-50 text-slate-600 text-xs uppercase">
            <th class="px-3 py-2.5 text-left rounded-l-lg">ชื่อห้อง\x3c/th>
            <th class="px-3 py-2.5 text-left">อาคาร\x3c/th>
            <th class="px-3 py-2.5 text-center">ความจุ\x3c/th>
            <th class="px-3 py-2.5 text-left">ประเภท\x3c/th>
            <th class="px-3 py-2.5 text-left">สิ่งอำนวยความสะดวก\x3c/th>
            <th class="px-3 py-2.5 text-center rounded-r-lg">จัดการ\x3c/th>
          \x3c/tr>
        \x3c/thead>
        <tbody>
          ${SchedState.rooms.map(r => `
            <tr class="border-b border-slate-100 hover:bg-slate-50">
              <td class="px-3 py-2.5 font-semibold text-slate-800">${escapeHTML(r.name)}\x3c/td>
              <td class="px-3 py-2.5">${escapeHTML(r.building||'-')}\x3c/td>
              <td class="px-3 py-2.5 text-center">${r.capacity||'-'}\x3c/td>
              <td class="px-3 py-2.5">${typeLabel[r.type]||r.type}\x3c/td>
              <td class="px-3 py-2.5 text-xs text-slate-500">${Array.isArray(r.facilities)?r.facilities.join(', '):'-'}\x3c/td>
              <td class="px-3 py-2.5 text-center">
                <div class="flex justify-center gap-1">
                  <button class="btn btn-light btn-icon text-primary" onclick="openRoomForm('${r.id}')" >
                    <i class='bx bx-edit'>\x3c/i>
                  \x3c/button>
                  <button class="btn btn-light btn-icon text-danger" onclick="deleteRoomConfirm('${r.id}')" >
                    <i class='bx bx-trash'>\x3c/i>
                  \x3c/button>
                \x3c/div>
              \x3c/td>
            \x3c/tr>
          `).join('')}
        \x3c/tbody>
      \x3c/table>
    \x3c/div>
  `;
}

function openRoomForm(id) {
  const r = id ? (SchedState.rooms.find(x => x.id === id) || {}) : {};
  const facOptions = ['โปรเจคเตอร์','TV/จอแสดงผล','แอร์','อุปกรณ์วิทยาศาสตร์','คอมพิวเตอร์','อินเทอร์เน็ต','เปียโน/ดนตรี','อุปกรณ์กีฬา'];

  Swal.fire({
    title: id ? 'แก้ไขห้อง' : 'เพิ่มห้องใหม่',
    width: 560,
    showCancelButton: true,
    confirmButtonText: '<i class="bx bx-save">\x3c/i> บันทึก',
    cancelButtonText: 'ยกเลิก',
    html: `
      <div style="text-align:left; font-size:14px;">
        <input type="hidden" id="rf_id" value="${escapeHTML(id||'')}">
        <div class="grid grid-cols-12 gap-2">
          <div class="col-span-8">
            <label class="form-label">ชื่อห้อง <span class="text-red-500">*\x3c/span>\x3c/label>
            <input type="text" id="rf_name" class="form-input" placeholder="ห้อง 201, Lab วิทย์ ..." value="${escapeHTML(r.name||'')}">
          \x3c/div>
          <div class="col-span-4">
            <label class="form-label">ประเภท\x3c/label>
            <select id="rf_type" class="form-input">
              <option value="classroom" ${(r.type||'classroom')==='classroom'?'selected':''}>ห้องเรียน\x3c/option>
              <option value="lab"       ${r.type==='lab'?'selected':''}>ห้องปฏิบัติการ\x3c/option>
              <option value="special"   ${r.type==='special'?'selected':''}>ห้องพิเศษ\x3c/option>
            \x3c/select>
          \x3c/div>
          <div class="col-span-6">
            <label class="form-label">อาคาร\x3c/label>
            <input type="text" id="rf_building" class="form-input" placeholder="อาคาร 1, อาคารวิทย์ ..." value="${escapeHTML(r.building||'')}">
          \x3c/div>
          <div class="col-span-6">
            <label class="form-label">ความจุ (คน)\x3c/label>
            <input type="number" id="rf_capacity" class="form-input" value="${r.capacity||40}">
          \x3c/div>
          <div class="col-span-12">
            <label class="form-label">สิ่งอำนวยความสะดวก\x3c/label>
            <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:4px;">
              ${facOptions.map(f => `
                <label style="display:flex; align-items:center; gap:6px; font-size:13px; cursor:pointer;">
                  <input type="checkbox" class="rf_fac" value="${f}"
                         ${Array.isArray(r.facilities)&&r.facilities.includes(f)?'checked':''}>
                  ${f}
                \x3c/label>
              `).join('')}
            \x3c/div>
          \x3c/div>
          <div class="col-span-12">
            <label class="form-label">หมายเหตุ\x3c/label>
            <input type="text" id="rf_note" class="form-input" value="${escapeHTML(r.note||'')}">
          \x3c/div>
        \x3c/div>
      \x3c/div>
      <style>
        .form-label { display:block; font-size:12px; font-weight:600; color:#475569; margin-bottom:3px; }
        .form-input { width:100%; padding:7px 10px; border:1.5px solid #E2E8F0; border-radius:8px; font-family:inherit; font-size:13px; background:#F8FAFC; box-sizing:border-box; }
        .form-input:focus { outline:none; border-color:#4F46E5; background:white; }
      \x3c/style>
    `,
    preConfirm: () => {
      const name = document.getElementById('rf_name').value.trim();
      if (!name) { Swal.showValidationMessage('กรุณากรอกชื่อห้อง'); return false; }
      const facs = Array.from(document.querySelectorAll('.rf_fac:checked')).map(el => el.value);
      return {
        id      : document.getElementById('rf_id').value || null,
        name, building: document.getElementById('rf_building').value,
        type    : document.getElementById('rf_type').value,
        capacity: document.getElementById('rf_capacity').value,
        facilities: facs,
        note    : document.getElementById('rf_note').value
      };
    }
  }).then(r => {
    if (!r.isConfirmed) return;
    showLoading('กำลังบันทึก...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        if (res.status === 'success') {
          showToast('success', res.message);
          // อัพเดต state
          if (id) {
            const idx = SchedState.rooms.findIndex(x => x.id === id);
            if (idx >= 0) SchedState.rooms[idx] = res.data;
          } else {
            SchedState.rooms.push(res.data);
          }
          renderRoomsTab();
        } else Swal.fire({ icon:'error', text:res.message });
      })
      .saveRoom(r.value, APP.token);
  });
}

function deleteRoomConfirm(id) {
  Swal.fire({
    title:'ยืนยันการลบห้อง?', icon:'warning',
    showCancelButton:true, confirmButtonText:'ลบ', cancelButtonText:'ยกเลิก', confirmButtonColor:'#DC2626'
  }).then(r => {
    if (!r.isConfirmed) return;
    showLoading('กำลังลบ...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        if (res.status === 'success') {
          showToast('success', res.message);
          SchedState.rooms = SchedState.rooms.filter(x => x.id !== id);
          renderRoomsTab();
        } else showToast('error', res.message);
      })
      .deleteRoom(id, APP.token);
  });
}


/* ============================================================
 *  TAB 5 — ตั้งค่าคาบเรียน
 * ============================================================ */
function renderPeriodsTab() {
  const area = document.getElementById('schedContent');
  if (!area) return;
  const periods = SchedState.periods.length > 0 ? SchedState.periods : [];

  area.innerHTML = `
    <div class="flex items-center justify-between mb-3">
      <div class="text-sm font-semibold text-slate-700">
        <i class='bx bx-time-five text-primary' >\x3c/i> ตั้งค่าคาบเรียน — ปีการศึกษา ${escapeHTML(SchedState.academic_year)} ภาคเรียน ${SchedState.semester}
      \x3c/div>
      <div class="flex gap-2">
        <button class="btn btn-light" onclick="resetDefaultPeriods()">
          <i class='bx bx-reset'>\x3c/i> รีเซ็ตเป็นค่ามาตรฐาน สพฐ.
        \x3c/button>
        <button class="btn btn-blue" onclick="savePeriodConfig()">
          <i class='bx bx-save'>\x3c/i> บันทึกคาบเรียน
        \x3c/button>
      \x3c/div>
    \x3c/div>

    <div class="page-card mb-3">
      <div class="page-card-body">
        <div class="text-xs text-slate-500 mb-3">
          <i class='bx bx-info-circle text-blue-500'>\x3c/i>
          คาบที่ติ๊ก "พัก/กิจกรรม" จะไม่แสดงในตารางสอนหลัก แต่แสดงเป็นแถวคั่น
        \x3c/div>
        <div style="overflow-x:auto;">
          <table class="min-w-full text-sm">
            <thead>
              <tr class="bg-slate-50 text-slate-600 text-xs uppercase">
                <th class="px-3 py-2 text-center" style="width:50px;">ลำดับ\x3c/th>
                <th class="px-3 py-2 text-left">ชื่อคาบ\x3c/th>
                <th class="px-3 py-2 text-center" style="width:110px;">เริ่ม\x3c/th>
                <th class="px-3 py-2 text-center" style="width:110px;">สิ้นสุด\x3c/th>
                <th class="px-3 py-2 text-center" style="width:100px;">พัก/กิจกรรม\x3c/th>
                <th class="px-3 py-2 text-center" style="width:50px;">\x3c/th>
              \x3c/tr>
            \x3c/thead>
            <tbody id="periodsTableBody">
              ${periods.map((p, i) => buildPeriodRow(p, i)).join('')}
            \x3c/tbody>
          \x3c/table>
        \x3c/div>
        <button class="btn btn-light mt-3" onclick="addPeriodRow()">
          <i class='bx bx-plus'>\x3c/i> เพิ่มคาบ
        \x3c/button>
      \x3c/div>
    \x3c/div>

    <style>
      .prd-input { padding:5px 8px; border:1.5px solid #E2E8F0; border-radius:6px; font-family:inherit; font-size:12px; background:#F8FAFC; box-sizing:border-box; width:100%; }
      .prd-input:focus { outline:none; border-color:#4F46E5; }
    \x3c/style>
  `;
}

function buildPeriodRow(p, i) {
  return `
    <tr data-pi="${i}" class="border-b border-slate-100">
      <td class="px-2 py-1.5 text-center text-slate-500">
        <input type="number" class="prd-input prd-no" value="${p.no}" style="width:50px; text-align:center;">
      \x3c/td>
      <td class="px-2 py-1.5">
        <input type="text" class="prd-input prd-label" value="${escapeHTML(p.label||'')}">
      \x3c/td>
      <td class="px-2 py-1.5">
        <input type="time" class="prd-input prd-start" value="${p.start||''}">
      \x3c/td>
      <td class="px-2 py-1.5">
        <input type="time" class="prd-input prd-end" value="${p.end||''}">
      \x3c/td>
      <td class="px-2 py-1.5 text-center">
        <input type="checkbox" class="prd-break" ${p.is_break?'checked':''}>
      \x3c/td>
      <td class="px-2 py-1.5 text-center">
        <button class="btn btn-light btn-icon" onclick="removePeriodRow(this)" title="ลบ" style="width:28px; height:28px;" class="text-danger">
          <i class='bx bx-minus' style="font-size:14px;">\x3c/i>
        \x3c/button>
      \x3c/td>
    \x3c/tr>
  `;
}

function addPeriodRow() {
  const tbody = document.getElementById('periodsTableBody');
  const i = tbody.querySelectorAll('tr').length;
  const tr = document.createElement('tr');
  tr.dataset.pi = i;
  tr.className = 'border-b border-slate-100';
  tr.innerHTML = buildPeriodRow({ no: i+1, label: 'คาบที่ '+(i+1), start:'', end:'', is_break:false }, i).replace(/<tr[^>]*>|<\/tr>/g,'');
  tbody.appendChild(tr);
}

function removePeriodRow(btn) {
  btn.closest('tr').remove();
}

function resetDefaultPeriods() {
  Swal.fire({
    title:'รีเซ็ตเป็นค่ามาตรฐาน สพฐ.?',
    text: '7 คาบ + หน้าเสาธง + พักกลางวัน',
    icon:'question',
    showCancelButton: true,
    confirmButtonText:'รีเซ็ต',
    cancelButtonText:'ยกเลิก'
  }).then(r => {
    if (!r.isConfirmed) return;
    SchedState.periods = [
      { no:0, label:'กิจกรรมหน้าเสาธง', start:'08:00', end:'08:30', is_break:true  },
      { no:1, label:'คาบที่ 1',          start:'08:30', end:'09:20', is_break:false },
      { no:2, label:'คาบที่ 2',          start:'09:20', end:'10:10', is_break:false },
      { no:3, label:'คาบที่ 3',          start:'10:10', end:'11:00', is_break:false },
      { no:4, label:'คาบที่ 4',          start:'11:00', end:'11:50', is_break:false },
      { no:5, label:'พักกลางวัน',        start:'11:50', end:'12:50', is_break:true  },
      { no:6, label:'คาบที่ 5',          start:'12:50', end:'13:40', is_break:false },
      { no:7, label:'คาบที่ 6',          start:'13:40', end:'14:30', is_break:false },
      { no:8, label:'คาบที่ 7',          start:'14:30', end:'15:20', is_break:false }
    ];
    renderPeriodsTab();
    showToast('success', 'รีเซ็ตแล้ว — กด "บันทึกคาบเรียน" เพื่อบันทึก');
  });
}

function savePeriodConfig() {
  const rows = document.querySelectorAll('#periodsTableBody tr');
  const periods = Array.from(rows).map(tr => ({
    no      : Number(tr.querySelector('.prd-no').value)    || 0,
    label   : tr.querySelector('.prd-label').value.trim(),
    start   : tr.querySelector('.prd-start').value,
    end     : tr.querySelector('.prd-end').value,
    is_break: tr.querySelector('.prd-break').checked
  })).filter(p => p.label);

  if (periods.length === 0) return showToast('warning', 'กรุณาเพิ่มคาบเรียนอย่างน้อย 1 คาบ');

  showLoading('กำลังบันทึก...');
  google.script.run
    .withSuccessHandler(res => {
      hideLoading();
      if (res.status === 'success') {
        SchedState.periods = res.data.periods;
        showToast('success', res.message);
      } else Swal.fire({ icon:'error', text:res.message });
    })
    .withFailureHandler(err => { hideLoading(); Swal.fire({ icon:'error', text:err.message||err }); })
    .savePeriodConfig({
      academic_year: SchedState.academic_year,
      semester     : SchedState.semester,
      periods      : periods,
      work_days    : [1,2,3,4,5]
    }, APP.token);
}


/* ============================================================
 *  PRINT
 * ============================================================ */
function printClassSchedule() {
  if (!SchedState.classroom) return showToast('warning', 'เลือกห้องเรียนก่อน');

  showLoading('กำลังเตรียมเอกสาร...');
  google.script.run
    .withSuccessHandler(res => {
      hideLoading();
      if (res.status !== 'success') return showToast('error', res.message);
      const directUrl = res.print_ticket
        ? `${GAS_URL}?action=printSchedule&classroom=${encodeURIComponent(SchedState.classroom||'')}&academic_year=${encodeURIComponent(SchedState.academic_year||'')}&semester=${encodeURIComponent(SchedState.semester||'1')}&ticket=${encodeURIComponent(res.print_ticket)}`
        : '';
      openHTMLDocument(res.html, `ตารางเรียน ชั้น ${SchedState.classroom}`, directUrl);
    })
    .withFailureHandler(err => {
      hideLoading();
      showToast('error', (err && err.message) || 'เกิดข้อผิดพลาดในการเตรียมเอกสาร');
    })
    .generateSchedulePrintHTML(SchedState.classroom, SchedState.academic_year, SchedState.semester, APP.token);
}

function printTeacherSchedule() {
  if (!SchedState.teacher_id) return showToast('warning', 'เลือกครูก่อน');
  const tObj = (SchedState.teachers || []).find(t => t.id === SchedState.teacher_id);
  const tName = tObj ? tObj.name : '';

  showLoading('กำลังเตรียมเอกสาร...');
  google.script.run
    .withSuccessHandler(res => {
      hideLoading();
      if (res.status !== 'success') return showToast('error', res.message);
      const directUrl = res.print_ticket
        ? `${GAS_URL}?action=printTeacherSchedule&teacher_id=${encodeURIComponent(SchedState.teacher_id||'')}&academic_year=${encodeURIComponent(SchedState.academic_year||'')}&semester=${encodeURIComponent(SchedState.semester||'1')}&ticket=${encodeURIComponent(res.print_ticket)}`
        : '';
      openHTMLDocument(res.html, `ตารางสอน ${tName}`, directUrl);
    })
    .withFailureHandler(err => {
      hideLoading();
      showToast('error', (err && err.message) || 'เกิดข้อผิดพลาดในการเตรียมเอกสาร');
    })
    .generateTeacherScheduleHTML(SchedState.teacher_id, SchedState.academic_year, SchedState.semester, APP.token);
}


/* ============================================================
 *  EXPORT / WORKLOAD
 * ============================================================ */
function exportClassScheduleXLS() {
  if (!SchedState.classroom) return;
  const cls = SchedState.classroom;
  const periods = SchedState.periods.filter(p => !p.is_break);

  const headers = ['วัน / เวลา', ...periods.map(p => p.label + '\\n' + p.start + '-' + p.end)];
  const rows = DAYS.map(d => {
    const cells = periods.map(p => {
      const e = SchedState.entries.find(x => x.classroom===cls && x.day===d.no && x.period_no===p.no);
      if (!e) return '';
      return (e.subject_name || e.activity_label || '') + (e.teacher_name ? ' (' + e.teacher_name + ')' : '');
    });
    return [d.label, ...cells];
  });
  exportToExcel(headers, rows, 'ตารางสอน_' + cls + '_' + SchedState.academic_year + '_' + SchedState.semester + '.xls');
  showToast('success', 'ดาวน์โหลดสำเร็จ');
}

function exportAllWorkload() {
  showLoading('กำลังคำนวณภาระงาน...');
  google.script.run
    .withSuccessHandler(res => {
      hideLoading();
      if (res.status !== 'success') return showToast('error', res.message);
      const headers = ['ชื่อ-นามสกุล','ฝ่าย/กลุ่มสาระ','จำนวนคาบ/สัปดาห์','ห้องที่สอน','วิชาที่สอน'];
      const rows = res.data.map(t => [
        t.teacher_name, t.department, t.periods_total,
        t.classrooms.join(', '), t.subjects_taught.join(', ')
      ]);
      exportToExcel(headers, rows, 'ภาระงานสอน_' + SchedState.academic_year + '_' + SchedState.semester + '.xls');
      showToast('success', 'ดาวน์โหลดสำเร็จ');
    })
    .getTeacherWorkload(SchedState.academic_year, SchedState.semester, APP.token);
}


/* ============================================================
 *  CONFLICT CHECK
 * ============================================================ */
function openConflictReport() {
  showLoading('กำลังตรวจสอบ...');
  google.script.run
    .withSuccessHandler(res => {
      hideLoading();
      if (res.status !== 'success') return showToast('error', res.message);

      if (res.total === 0) {
        return Swal.fire({ icon:'success', title:'ไม่พบ Conflict!', text:'ตารางสอนไม่มีความขัดแย้ง', timer:2000 });
      }

      Swal.fire({
        title: 'พบ Conflict ' + res.total + ' รายการ',
        width: 680,
        icon: 'warning',
        showCloseButton: true,
        showConfirmButton: false,
        html: `
          <div style="text-align:left; max-height:400px; overflow-y:auto;">
            ${res.conflicts.map(c => `
              <div style="background:#FEF3C7; border-left:3px solid #F59E0B; padding:10px 14px; border-radius:0 8px 8px 0; margin-bottom:10px;">
                <div style="font-weight:700; color:#92400E; font-size:13px;">
                  ${c.type === 'teacher' ? '<i class="bx bxs-user">\x3c/i>' : '<i class="bx bxs-door-open">\x3c/i>'}
                  วัน${(DAYS.find(d=>d.no===c.day)||{}).label||c.day} คาบที่ ${c.period_no}
                \x3c/div>
                <div style="font-size:13px; color:#78350F; margin-top:4px;">${escapeHTML(c.message)}\x3c/div>
              \x3c/div>
            `).join('')}
          \x3c/div>
        `
      });
    })
    .getAllConflicts(SchedState.academic_year, SchedState.semester, APP.token);
}


/* ============================================================
 *  COPY SCHEDULE
 * ============================================================ */
function openCopyScheduleDlg() {
  const year = SchedState.academic_year;
  const nextYear = String(Number(year) + 1);
  Swal.fire({
    title: 'คัดลอกตารางสอน',
    width: 540,
    showCancelButton: true,
    confirmButtonText: '<i class="bx bx-copy">\x3c/i> คัดลอก',
    cancelButtonText: 'ยกเลิก',
    html: `
      <div style="text-align:left; font-size:14px;">
        <div class="text-xs text-slate-500 mb-3">คัดลอกตารางสอนทั้งหมดจากเทอมหนึ่งไปอีกเทอม\x3c/div>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <div class="text-sm font-semibold text-slate-700 mb-2">ต้นทาง\x3c/div>
            <div>
              <label class="form-label">ปีการศึกษา\x3c/label>
              <select id="cp_from_year" class="form-input">
                ${[year, String(Number(year)-1)].map(y => `<option value="${y}">${y}\x3c/option>`).join('')}
              \x3c/select>
            \x3c/div>
            <div class="mt-2">
              <label class="form-label">ภาคเรียน\x3c/label>
              <select id="cp_from_sem" class="form-input">
                <option value="1">1\x3c/option><option value="2">2\x3c/option>
              \x3c/select>
            \x3c/div>
          \x3c/div>
          <div>
            <div class="text-sm font-semibold text-slate-700 mb-2">ปลายทาง\x3c/div>
            <div>
              <label class="form-label">ปีการศึกษา\x3c/label>
              <select id="cp_to_year" class="form-input">
                ${[year, nextYear].map(y => `<option value="${y}" ${y===nextYear?'selected':''}>${y}\x3c/option>`).join('')}
              \x3c/select>
            \x3c/div>
            <div class="mt-2">
              <label class="form-label">ภาคเรียน\x3c/label>
              <select id="cp_to_sem" class="form-input">
                <option value="1">1\x3c/option><option value="2">2\x3c/option>
              \x3c/select>
            \x3c/div>
          \x3c/div>
        \x3c/div>
        <div class="mt-3 p-3 rounded-lg" style="background:#FEF3C7; border:1px solid #F59E0B;">
          <div class="text-xs text-amber-800"><i class='bx bx-error'>\x3c/i> ระบบจะลบตารางสอนเดิมของปลายทางก่อน แล้ว copy ใหม่ทั้งหมด\x3c/div>
        \x3c/div>
      \x3c/div>
      <style>
        .form-label { display:block; font-size:12px; font-weight:600; color:#475569; margin-bottom:3px; }
        .form-input { width:100%; padding:7px 10px; border:1.5px solid #E2E8F0; border-radius:8px; font-family:inherit; font-size:13px; background:#F8FAFC; box-sizing:border-box; }
      \x3c/style>
    `,
    preConfirm: () => ({
      fromYear: document.getElementById('cp_from_year').value,
      fromSem : document.getElementById('cp_from_sem').value,
      toYear  : document.getElementById('cp_to_year').value,
      toSem   : document.getElementById('cp_to_sem').value
    })
  }).then(r => {
    if (!r.isConfirmed) return;
    const d = r.value;
    if (d.fromYear === d.toYear && d.fromSem === d.toSem) {
      return showToast('warning', 'ต้นทางและปลายทางต้องไม่เหมือนกัน');
    }
    showLoading('กำลัง Copy...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        if (res.status === 'success') Swal.fire({ icon:'success', title:'สำเร็จ', text:res.message });
        else Swal.fire({ icon:'error', text:res.message });
      })
      .copyScheduleSemester(d.fromYear, d.fromSem, d.toYear, d.toSem, APP.token);
  });
}


/* ============================================================
 *  CLEAR CLASSROOM
 * ============================================================ */
function clearClassScheduleConfirm() {
  if (!SchedState.classroom) return;
  Swal.fire({
    title: 'ล้างตารางสอน ' + SchedState.classroom + '?',
    text : 'ข้อมูลคาบเรียนทั้งหมดของห้องนี้ในภาคเรียนนี้จะถูกลบออกจากระบบ',
    icon:'warning',
    showCancelButton:true,
    confirmButtonText:'ล้างทั้งหมด',
    cancelButtonText:'ยกเลิก',
    confirmButtonColor:'#DC2626'
  }).then(r => {
    if (!r.isConfirmed) return;
    showLoading('กำลังล้างตารางสอน...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        if (res.status === 'success') {
          showToast('success', res.message || 'ล้างตารางสอนสำเร็จ');
          SchedState.entries = SchedState.entries.filter(e => !(
            e.classroom === SchedState.classroom &&
            String(e.academic_year) === String(SchedState.academic_year) &&
            String(e.semester) === String(SchedState.semester)
          ));
          SchedState.isDirty = false;
          renderClassView();
        } else {
          Swal.fire({ icon:'error', title:'ผิดพลาด', text:res.message });
        }
      })
      .withFailureHandler(err => {
        hideLoading();
        Swal.fire({ icon:'error', text: err.message || err });
      })
      .clearClassroomSchedule(SchedState.classroom, SchedState.academic_year, SchedState.semester, APP.token);
  });
}

function printAllClassSchedules() {
  if (!SchedState.classrooms || SchedState.classrooms.length === 0) return showToast('warning', 'ไม่มีข้อมูลชั้นเรียน');

  showLoading('กำลังเตรียมเอกสารทั้งหมด (อาจใช้เวลาสักครู่)...');
  google.script.run
    .withSuccessHandler(res => {
      hideLoading();
      if (res.status !== 'success') return showToast('error', res.message);
      const directUrl = res.print_ticket
        ? `${GAS_URL}?action=printAllSchedules&type=class&academic_year=${encodeURIComponent(SchedState.academic_year||'')}&semester=${encodeURIComponent(SchedState.semester||'1')}&ticket=${encodeURIComponent(res.print_ticket)}`
        : '';
      openHTMLDocument(res.html, 'พิมพ์ตารางเรียนทุกห้อง', directUrl);
    })
    .withFailureHandler(err => {
      hideLoading();
      showToast('error', (err && err.message) || 'เกิดข้อผิดพลาดในการโหลดตาราง');
    })
    .generateAllSchedulesPrintHTML('class', SchedState.classrooms, SchedState.academic_year, SchedState.semester, APP.token);
}

function printAllTeacherSchedules() {
  if (!SchedState.teachers || SchedState.teachers.length === 0) return showToast('warning', 'ไม่มีข้อมูลครู');
  const ids = SchedState.teachers.map(t => t.id);

  showLoading('กำลังเตรียมเอกสารทั้งหมด (อาจใช้เวลาสักครู่)...');
  google.script.run
    .withSuccessHandler(res => {
      hideLoading();
      if (res.status !== 'success') return showToast('error', res.message);
      const directUrl = res.print_ticket
        ? `${GAS_URL}?action=printAllSchedules&type=teacher&academic_year=${encodeURIComponent(SchedState.academic_year||'')}&semester=${encodeURIComponent(SchedState.semester||'1')}&ticket=${encodeURIComponent(res.print_ticket)}`
        : '';
      openHTMLDocument(res.html, 'พิมพ์ตารางสอนของครูทั้งหมด', directUrl);
    })
    .withFailureHandler(err => {
      hideLoading();
      showToast('error', (err && err.message) || 'เกิดข้อผิดพลาดในการโหลดตาราง');
    })
    .generateAllSchedulesPrintHTML('teacher', ids, SchedState.academic_year, SchedState.semester, APP.token);
}
