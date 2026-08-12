// DEV-ONLY stub team rows (Phase 2 verification path A). NEVER imported unless
// IS_DEV is true (see devMode.ts). Shape mirrors GET /scorecard/team EXACTLY —
// including pg's string-typed COUNT/ROUND columns — so the ExecDashboard derivation
// runs the identical code path on stub rows as on real rows. Nothing here is an
// aggregate: the index/strata/nodes are still computed from these rows, never faked.
//
// Purpose: eyeball the spatial layout, RAG banding, and role gating locally without
// seeded Auth0 users. A visible "DEV STUB DATA" banner marks it on screen.

export const DEV_EXEC_STUB = {
  cycle_id: 'dev-cycle-0000-0000-0000-000000000001',
  cycles: [{ id: 'dev-cycle-0000-0000-0000-000000000001', name: 'DEV — H2 2026 Review', status: 'active' }],
  // pg emits COUNT()/ROUND() as strings and NULL for unscored — mirrored verbatim.
  team: [
    { id: 'd1', full_name: 'Ava Fernandes',   email: 'ava@dev',   department_name: 'Operations', designation_name: 'Senior Analyst', employment_status: 'active',    total_kpis: '6', live_kpis: '6', green_kpis: '5', amber_kpis: '1', red_kpis: '0', pending_manager: '0', pending_hr: '0', calculated_score: '92.4' },
    { id: 'd2', full_name: 'Rohan Mehta',      email: 'rohan@dev', department_name: 'Operations', designation_name: 'Team Lead',      employment_status: 'active',    total_kpis: '5', live_kpis: '5', green_kpis: '2', amber_kpis: '2', red_kpis: '1', pending_manager: '0', pending_hr: '0', calculated_score: '74.1' },
    { id: 'd3', full_name: 'Ishaan Kapoor',    email: 'ishaan@dev',department_name: 'Operations', designation_name: 'Analyst',        employment_status: 'probation', total_kpis: '4', live_kpis: '3', green_kpis: '0', amber_kpis: '1', red_kpis: '2', pending_manager: '1', pending_hr: '0', calculated_score: '58.0' },
    { id: 'd4', full_name: 'Meera Nair',       email: 'meera@dev', department_name: 'Finance',    designation_name: 'AVP',            employment_status: 'active',    total_kpis: '7', live_kpis: '7', green_kpis: '6', amber_kpis: '1', red_kpis: '0', pending_manager: '0', pending_hr: '0', calculated_score: '88.7' },
    { id: 'd5', full_name: 'Karan Shah',       email: 'karan@dev', department_name: 'Finance',    designation_name: 'Analyst',        employment_status: 'active',    total_kpis: '5', live_kpis: '5', green_kpis: '3', amber_kpis: '1', red_kpis: '1', pending_manager: '0', pending_hr: '1', calculated_score: '79.3' },
    { id: 'd6', full_name: 'Priya Sundaram',   email: 'priya@dev', department_name: 'Finance',    designation_name: 'Senior Analyst', employment_status: 'active',    total_kpis: '6', live_kpis: '6', green_kpis: '1', amber_kpis: '2', red_kpis: '3', pending_manager: '0', pending_hr: '0', calculated_score: '61.5' },
    { id: 'd7', full_name: 'Daniel Osei',      email: 'daniel@dev',department_name: 'Engineering',designation_name: 'Staff Engineer',  employment_status: 'active',    total_kpis: '8', live_kpis: '8', green_kpis: '7', amber_kpis: '1', red_kpis: '0', pending_manager: '0', pending_hr: '0', calculated_score: '90.2' },
    { id: 'd8', full_name: 'Sara Lindqvist',   email: 'sara@dev',  department_name: 'Engineering',designation_name: 'Manager',         employment_status: 'active',    total_kpis: '6', live_kpis: '6', green_kpis: '5', amber_kpis: '1', red_kpis: '0', pending_manager: '0', pending_hr: '0', calculated_score: '86.9' },
    { id: 'd9', full_name: 'Tomás Rivera',     email: 'tomas@dev', department_name: 'Engineering',designation_name: 'Engineer',        employment_status: 'on_leave',  total_kpis: '5', live_kpis: '4', green_kpis: '2', amber_kpis: '2', red_kpis: '0', pending_manager: '0', pending_hr: '0', calculated_score: '81.0' },
    { id: 'd10', full_name: 'Naledi Dlamini',  email: 'naledi@dev',department_name: 'People',     designation_name: 'HR Partner',      employment_status: 'active',    total_kpis: '4', live_kpis: '4', green_kpis: '3', amber_kpis: '1', red_kpis: '0', pending_manager: '0', pending_hr: '0', calculated_score: '84.6' },
    { id: 'd11', full_name: 'Wei Chen',        email: 'wei@dev',   department_name: 'People',     designation_name: 'Recruiter',       employment_status: 'active',    total_kpis: '3', live_kpis: '3', green_kpis: '2', amber_kpis: '1', red_kpis: '0', pending_manager: '0', pending_hr: '0', calculated_score: '77.8' },
    // Unscored rows exercise the null-score path (not-yet-scored strata + node).
    { id: 'd12', full_name: 'Lucas Braun',     email: 'lucas@dev', department_name: 'People',     designation_name: 'Coordinator',     employment_status: 'active',    total_kpis: '2', live_kpis: '0', green_kpis: '0', amber_kpis: '0', red_kpis: '0', pending_manager: '2', pending_hr: '0', calculated_score: null },
    { id: 'd13', full_name: 'Fatima Zahra',    email: 'fatima@dev',department_name: 'Operations', designation_name: 'Analyst',         employment_status: 'active',    total_kpis: '3', live_kpis: '0', green_kpis: '0', amber_kpis: '0', red_kpis: '0', pending_manager: '1', pending_hr: '1', calculated_score: null },
  ],
} as const
