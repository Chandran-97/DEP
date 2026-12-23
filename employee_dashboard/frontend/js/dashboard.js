/* =========================================================
   DEP EMPLOYEE DASHBOARD — MERGED VERSION

   Features:
   - Global/faceted filtering
   - KPI filtering
   - Technical skills filtering
   - Client filtering
   - Location and YOE filtering
   - Billability filtering
   - Work status filtering
   - Allocation filtering
   - Column filters + global search
   - Missing employee details
   - Excel export
   - Refresh
   - Logout
   - Automatic workbook change detection
========================================================= */

let charts = {};
let allEmployees = [];
let displayedEmployees = [];
let dashboardSummary = {};
let version = null;
let busy = false;

let activeKpi = null;
let activeLocation = null;
let activeYoeRange = null;
let activeBillability = null;
let activeWorkStatus = null;
let activeAllocation = null;
let activeSkill = "";

const technicalSkills = ['Python', 'DATABRICKS', 'SQL', 'PySpark', 'AWS', 'Azure', 'GCP', 'Cloud'];
const technicalSkillTerms = {
    Python: ['python'],
    SQL: ['sql'],
    DATABRICKS: ['databricks'],
    PySpark: ['pyspark'],
    AWS: ['aws'],
    Azure: ['azure'],
    GCP: ['gcp'],
    Cloud: ['cloud', 'aws', 'azure', 'gcp']
};

const $ = id => document.getElementById(id);

const palette = [
    '#7769d8',
    '#28a77a',
    '#e9a24c',
    '#5794dc',
    '#d96f83',
    '#7b8ca8',
    '#45b7b1'
];

const YOE_LABELS = [
    '0–2 Years',
    '3–5 Years',
    '6–10 Years',
    '11–15 Years',
    '16+ Years'
];

const YOE_COLORS = [
    '#7769d8',
    '#28a77a',
    '#5794dc',
    '#e9a24c',
    '#d96f83'
];

const technicalSkills = [
    'Python',
    'DATABRICKS',
    'SQL',
    'PySpark',
    'AWS',
    'Azure',
    'GCP',
    'Cloud'
];

const technicalSkillTerms = {
    Python: ['python'],
    SQL: ['sql'],
    DATABRICKS: ['databricks'],
    PySpark: ['pyspark'],
    AWS: ['aws'],
    Azure: ['azure'],
    GCP: ['gcp'],
    Cloud: ['cloud', 'aws', 'azure', 'gcp']
};

/* =========================================================
   GENERAL UTILITIES
========================================================= */

function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

async function api(url) {
    const response = await fetch(url, {
        cache: 'no-store'
    });

    if (response.status === 401) {
        location.href = '/login';
        throw new Error('Session expired. Please sign in again.');
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.detail || `Request failed (${response.status})`
        );
    }

    return data;
}

function showError(message) {
    const element = $('error');

    if (!element) return;

    element.textContent = message;
    element.classList.remove('d-none');
}

function hideError() {
    $('error')?.classList.add('d-none');
}

function metric(id, value, available = true) {
    const element = $(id);

    if (!element) return;

    element.textContent = available
        ? Number(value || 0).toLocaleString()
        : 'N/A';
}

function employeeField(employee, candidates) {
    for (const key of candidates) {
        const value = employee?.[key];

        if (
            value !== undefined &&
            value !== null &&
            String(value).trim() !== ''
        ) {
            return String(value).trim();
        }
    }

    return '';
}

/* =========================================================
   FIELD MAPPING
========================================================= */

const LOCATION_FIELDS = [
    'location',
    'Location'
];

const BILL_FIELDS = [
    'billable_status',
    'billability_status',
    'billability',
    'Billability Status',
    'Billable Status'
];

const WORK_FIELDS = [
    'work_status',
    'workstatus',
    'status',
    'Work Status'
];

const ALLOCATION_FIELDS = [
    'allocation_status',
    'allocation',
    'allocationstatus',
    'Allocation Status'
];

const CERT_FIELDS = [
    'certification_status',
    'certificationStatus',
    'Certification Status'
];

const BGV_FIELDS = [
    'bgv_status',
    'BGV Status',
    'bgvStatus'
];

/* =========================================================
   YOE UTILITIES
========================================================= */

function getYoeValue(employee) {
    const raw =
        employee.yoe ??
        employee.YOE ??
        employee.years_of_experience ??
        employee.experience ??
        employee['Years of Experience'];

    if (
        raw === null ||
        raw === undefined ||
        String(raw).trim() === '' ||
        String(raw).trim().toLowerCase() === 'not provided'
    ) {
        return null;
    }

    const parsed = parseFloat(
        String(raw).replace(/[^\d.]/g, '')
    );

    return Number.isFinite(parsed) ? parsed : null;
}

function matchesYoeRange(employee, range) {
    const years = getYoeValue(employee);

    if (years === null) return false;

    switch (range) {
        case '0–2 Years':
            return years >= 0 && years <= 2;

        case '3–5 Years':
            return years > 2 && years <= 5;

        case '6–10 Years':
            return years > 5 && years <= 10;

        case '11–15 Years':
            return years > 10 && years <= 15;

        case '16+ Years':
            return years > 15;

        default:
            return true;
    }
}

function yoeLabel(employee) {
    const years = getYoeValue(employee);

    if (years === null) return 'Not provided';

    if (years <= 2) return YOE_LABELS[0];
    if (years <= 5) return YOE_LABELS[1];
    if (years <= 10) return YOE_LABELS[2];
    if (years <= 15) return YOE_LABELS[3];

    return YOE_LABELS[4];
}

/* =========================================================
   EMPLOYEE TABLE COLUMNS
========================================================= */

const tableColumns = [
    ['serial_number', '#'],
    ['employee_id', 'Employee ID'],
    ['name', 'Employee Name'],
    ['technical_skills', 'Technical Skills'],
    ['yoe', 'YOE'],
    ['email', 'Email'],
    ['doj_dep', 'DOJ DEP'],
    ['internal_external', 'Internal/External'],
    ['project', 'Mapped to Project'],
    ['billable_from', 'Billable from'],
    ['client_name', 'Client Name'],
    ['certification', 'Certification Name'],
    ['certification_completion_date', 'Date of Completion'],
    ['certification_expected_date', 'Expected Date of Completion'],
    ['profiles_uploaded', 'Profiles Uploaded'],
    ['contact_number', 'Contact Number'],
    ['bgv_status', 'BGV Status']
];

/* =========================================================
   EMPLOYEE STATUS
========================================================= */

function normStatus(value) {
    return String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/[_ ]+/g, ' ');
}

function isBillable(employee) {
    return [
        'billable',
        'yes',
        'y',
        'true',
        '1'
    ].includes(
        normStatus(employeeField(employee, BILL_FIELDS))
    );
}

function isNonBillable(employee) {
    return [
        'not yet billable',
        'non-billable',
        'non billable',
        'no',
        'n',
        'false',
        '0',
        'not billable',
        'pending',
        'future'
    ].includes(
        normStatus(employeeField(employee, BILL_FIELDS))
    );
}

function isCertified(employee) {
    return [
        'completed',
        'certified',
        'yes',
        'y'
    ].includes(
        normStatus(employeeField(employee, CERT_FIELDS))
    );
}

function isBgvPending(employee) {
    return [
        'pending',
        'bgv pending'
    ].includes(
        normStatus(employeeField(employee, BGV_FIELDS))
    );
}

function matchesKpi(employee, kpi = activeKpi) {
    if (!kpi) return true;

    if (kpi === 'total') return true;
    if (kpi === 'certified') return isCertified(employee);
    if (kpi === 'billable') return isBillable(employee);
    if (kpi === 'non_billable') return isNonBillable(employee);
    if (kpi === 'bgv_pending') return isBgvPending(employee);

    return true;
}

/* =========================================================
   TECHNICAL SKILL FILTER
========================================================= */

const TECHNICAL_SKILL_FIELDS = [
    'technical_skills',
    'Technical Skills',
    'technical skill',
    'Technical Skill',
    'skills',
    'Skills',
    'skill'
];

function employeeHasSkill(employee, skill) {
    // Read skill data robustly across common Excel/API column-name variants.
    let raw = employeeField(employee, TECHNICAL_SKILL_FIELDS);

    // If normalized fields are not found, scan keys case-insensitively.
    if (!raw && employee && typeof employee === 'object') {
        const candidateKeys = TECHNICAL_SKILL_FIELDS.map(key => key.toLowerCase());
        for (const [key, value] of Object.entries(employee)) {
            if (candidateKeys.includes(key.toLowerCase()) && value != null) {
                raw = String(value);
                break;
            }
        }
    }

    const value = String(raw || '').toLowerCase();
    const terms = technicalSkillTerms[skill] || [skill.toLowerCase()];

    return terms.some(term => {
        // Match a skill as a token; allow separators such as commas, slash,
        // pipes, semicolons, and line breaks without matching partial words.
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, 'i').test(value);
    });
}

/* =========================================================
   ACTIVE COLUMN FILTERS
========================================================= */

function getActiveColumnFilters() {
    return [...document.querySelectorAll('.column-filter')]
        .filter(select => select.value !== '')
        .map(select => [
            select.dataset.key,
            select.value
        ]);
}

/* =========================================================
   GLOBAL FILTER ENGINE
========================================================= */

function filteredEmployees(exclude = {}) {
    const query = exclude.search
        ? ''
        : ($('search')?.value || '').trim().toLowerCase();

    const columns = exclude.columns
        ? []
        : getActiveColumnFilters();

    return allEmployees.filter(employee => {

        /* Column filters */

        if (!columns.every(([key, value]) =>
            String(employee[key] ?? '').trim() === value
        )) {
            return false;
        }

        /* Client filter */

        if (
            !exclude.client &&
            selectedClient &&
            String(employee.client_name ?? '').trim() !== selectedClient
        ) {
            return false;
        }

        /* Technical skill */

        if (
            !exclude.skill &&
            activeSkill &&
            !employeeHasSkill(employee, activeSkill)
        ) {
            return false;
        }

        /* Location */

        if (
            !exclude.location &&
            activeLocation &&
            employeeField(employee, LOCATION_FIELDS) !== activeLocation
        ) {
            return false;
        }

        /* YOE */

        if (
            !exclude.yoe &&
            activeYoeRange &&
            !matchesYoeRange(employee, activeYoeRange)
        ) {
            return false;
        }

        /* KPI */

        if (
            !exclude.kpi &&
            activeKpi &&
            !matchesKpi(employee, activeKpi)
        ) {
            return false;
        }

        /* Billability */

        if (
            !exclude.billability &&
            activeBillability &&
            employeeField(employee, BILL_FIELDS) !== activeBillability
        ) {
            return false;
        }

        /* Work Status */

        if (
            !exclude.work &&
            activeWorkStatus &&
            employeeField(employee, WORK_FIELDS) !== activeWorkStatus
        ) {
            return false;
        }

        /* Allocation Status */

        if (
            !exclude.allocation &&
            activeAllocation &&
            employeeField(employee, ALLOCATION_FIELDS) !== activeAllocation
        ) {
            return false;
        }

        /* Global Search */

        if (
            query &&
            !tableColumns.some(([key]) =>
                String(employee[key] ?? '')
                    .toLowerCase()
                    .includes(query)
            )
        ) {
            return false;
        }

        return true;
    });
}

/* =========================================================
   AGGREGATION UTILITIES
========================================================= */

function countByField(rows, candidates, includeMissing = false) {
    const map = new Map();

    rows.forEach(employee => {
        const value =
            employeeField(employee, candidates) || 'Not provided';

        if (!includeMissing && value === 'Not provided') {
            return;
        }

        map.set(
            value,
            (map.get(value) || 0) + 1
        );
    });

    return [...map.entries()]
        .map(([label, count]) => ({
            label,
            count
        }))
        .sort((a, b) =>
            a.label.localeCompare(
                b.label,
                undefined,
                {
                    numeric: true,
                    sensitivity: 'base'
                }
            )
        );
}

function countYoeRanges(rows) {
    const counts = YOE_LABELS.map(() => 0);
    let missing = 0;

    rows.forEach(employee => {
        const label = yoeLabel(employee);

        if (label === 'Not provided') {
            missing++;
        } else {
            counts[YOE_LABELS.indexOf(label)]++;
        }
    });

    return {
        items: YOE_LABELS.map((label, index) => ({
            label,
            count: counts[index]
        })),
        missing
    };
}

function countDistinctLocations(rows) {
    return new Set(
        rows.map(employee =>
            employeeField(employee, LOCATION_FIELDS)
        ).filter(Boolean)
    ).size;
}

/* =========================================================
   CHART UTILITIES
========================================================= */

function chartColors(labels, baseColors, selected) {
    return labels.map((label, index) => {
        const color = baseColors[index % baseColors.length];

        return selected && label !== selected
            ? `${color}66`
            : color;
    });
}

function destroyChart(id) {
    if (charts[id]) {
        charts[id].destroy();
        delete charts[id];
    }
}

function drawChart(
    id,
    type,
    labels,
    data,
    colors = palette,
    selected = null,
    yoeChart = false
) {
    const canvas = $(id);

    if (!canvas || typeof Chart === 'undefined') return;

    destroyChart(id);

    const baseColors = Array.isArray(colors)
        ? colors
        : palette;

    const displayColors = chartColors(
        labels,
        baseColors,
        selected
    );

    charts[id] = new Chart(canvas, {
        type,

        data: {
            labels,

            datasets: [{
                data,
                backgroundColor: displayColors,
                borderWidth: 0,
                borderRadius: type === 'bar' ? 6 : 0,
                hoverOffset: 5,
                barThickness: yoeChart ? 35 : undefined
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: false
                },

                tooltip: {
                    backgroundColor: '#202741',
                    padding: 10,
                    cornerRadius: 8
                }
            },

            ...(type === 'bar' ? {
                indexAxis: id === 'locationChart'
                    ? 'y'
                    : 'x',

                onClick: (event, elements, chart) => {
                    if (!elements.length) return;

                    const label =
                        chart.data.labels[elements[0].index];

                    if (id === 'locationChart') {
                        activeLocation =
                            activeLocation === label
                                ? null
                                : label;
                    }

                    if (id === 'yoeChart') {
                        activeYoeRange =
                            activeYoeRange === label
                                ? null
                                : label;
                    }

                    updateDashboardFromFilters();
                },

                scales: id === 'locationChart' ? {
                    x: {
                        grid: {
                            color: '#f0f2f7'
                        },
                        ticks: {
                            font: {
                                size: 9
                            },
                            color: '#9aa3b3'
                        }
                    },

                    y: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            font: {
                                size: 9
                            },
                            color: '#657087'
                        }
                    }
                } : {
                    x: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            color: '#8490AA'
                        }
                    },

                    y: {
                        beginAtZero: true,
                        ticks: {
                            stepSize: 1,
                            color: '#8490AA'
                        },
                        grid: {
                            color: '#EEF1F7'
                        }
                    }
                }
            } : {
                cutout: '70%',

                onClick: (event, elements, chart) => {
                    if (!elements.length) return;

                    const label =
                        chart.data.labels[elements[0].index];

                    if (id === 'billChart') {
                        activeBillability =
                            activeBillability === label
                                ? null
                                : label;

                        updateDashboardFromFilters();
                    }

                    if (id === 'skillsChart') {
                        activeSkill =
                            activeSkill === label
                                ? ''
                                : label;

                        updateDashboardFromFilters();
                    }
                }
            })
        }
    });
}

/* =========================================================
   LOCATION CHART
========================================================= */

function renderLocationChart(rows) {
    const items = countByField(rows, LOCATION_FIELDS);

    drawChart(
        'locationChart',
        'bar',
        items.map(item => item.label),
        items.map(item => item.count),
        palette,
        activeLocation
    );
}

/* =========================================================
   YOE CHART
========================================================= */

function renderYoeChart(rows) {
    const result = countYoeRanges(rows);
    const items = result.items;

    drawChart(
        'yoeChart',
        'bar',
        items.map(item => item.label),
        items.map(item => item.count),
        YOE_COLORS,
        activeYoeRange,
        true
    );

    const note = $('yoe-missing-note');

    if (note) {
        note.textContent = result.missing
            ? `${result.missing} employees have no YOE value`
            : '';
    }
}

/* =========================================================
   BILLABILITY CHART
========================================================= */

function renderBillChart(rows) {
    const items = countByField(rows, BILL_FIELDS);
    const labels = items.map(item => item.label);

    drawChart(
        'billChart',
        'doughnut',
        labels,
        items.map(item => item.count),
        palette,
        activeBillability
    );

    const legend = $('bill-legend');

    if (!legend) return;

    legend.innerHTML = items.length
        ? items.slice(0, 4).map((item, index) => `
            <span>
                <i class="legend-dot"
                   style="background:${palette[index % palette.length]}"></i>
                ${esc(item.label)} (${item.count.toLocaleString()})
            </span>
        `).join('')
        : '<span>Billability not provided in source</span>';
}

/* =========================================================
   TECHNICAL SKILLS CHART
   Separate canvas: skillsChart
========================================================= */

function renderTechnicalSkills(rows) {
    const counts = technicalSkills.map(skill => ({
        label: skill,
        count: rows.filter(employee =>
            employeeHasSkill(employee, skill)
        ).length
    }));

    drawChart(
        'skillsChart',
        'doughnut',
        counts.map(item => item.label),
        counts.map(item => item.count),
        palette,
        activeSkill
    );

    const legend = $('skills-legend');

    if (!legend) return;

    legend.innerHTML = counts.map((item, index) => `
        <button type="button"
            class="skill-legend-button ${activeSkill === item.label ? 'selected' : ''}"
            data-skill="${esc(item.label)}"
            aria-pressed="${activeSkill === item.label}">

            <i class="legend-dot"
               style="background:${palette[index % palette.length]}"></i>

            ${esc(item.label)} (${item.count.toLocaleString()})
        </button>
    `).join('');

    legend.querySelectorAll('.skill-legend-button').forEach(button => {
        button.addEventListener('click', () => {
            activeSkill =
                activeSkill === button.dataset.skill
                    ? ''
                    : button.dataset.skill;

            updateDashboardFromFilters();

            if (activeSkill) {
                $('people')?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        });
    });
}

/* =========================================================
   CLIENT DISTRIBUTION
========================================================= */

function renderClientDistribution(rows) {
    const host = $('client-distribution');
    const totalClients = $('total-clients');

    if (!host || !totalClients) return;

    const clients = countByField(
        rows,
        ['client_name', 'client'],
        false
    )
        .filter(item =>
            item.label &&
            item.label !== 'Not provided'
        )
        .sort((a, b) => b.count - a.count);

    totalClients.textContent =
        clients.length.toLocaleString();

    if (!clients.length) {
        host.innerHTML =
            '<div class="empty-state">No client names found.</div>';
        return;
    }

    const maximum = Math.max(
        ...clients.map(item => item.count),
        1
    );

    host.innerHTML = clients.map((item, index) => `
        <button type="button"
            class="client-row ${selectedClient === item.label ? 'selected' : ''}"
            data-client="${esc(item.label)}">

            <span class="client-row-top">
                <span class="client-name">
                    <i class="status-dot"
                       style="background:${palette[index % palette.length]}"></i>
                    ${esc(item.label)}
                </span>

                <b>${item.count.toLocaleString()} employees</b>
            </span>

            <span class="client-bar-track">
                <span class="client-bar-fill"
                    style="width:${Math.max(
                        3,
                        (item.count / maximum) * 100
                    )}%;background:${palette[index % palette.length]}">
                </span>
            </span>

        </button>
    `).join('');

    host.querySelectorAll('.client-row').forEach(button => {
        button.addEventListener('click', () => {
            selectedClient =
                selectedClient === button.dataset.client
                    ? ''
                    : button.dataset.client;

            updateDashboardFromFilters();

            if (selectedClient) {
                $('people')?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        });
    });
}

/* =========================================================
   WORK STATUS AND ALLOCATION STATUS
========================================================= */

function renderDist(id, items, type) {
    const element = $(id);

    if (!element) return;

    if (!items?.length) {
        element.innerHTML =
            '<div class="empty-state">No source data available</div>';
        return;
    }

    const active = type === 'work'
        ? activeWorkStatus
        : activeAllocation;

    element.innerHTML = items.slice(0, 8).map((item, index) => {
        const selected = active === item.label;

        return `
            <div class="status-row clickable-filter ${selected ? 'selected' : ''}"
                role="button"
                tabindex="0"
                data-filter-label="${esc(item.label)}"
                data-filter-type="${type}"
                title="Click to filter employees">

                <span class="status-label">
                    <i class="status-dot"
                       style="background:${palette[index % palette.length]}"></i>
                    ${esc(item.label)}
                </span>

                <b class="status-count">
                    ${item.count.toLocaleString()}
                </b>
            </div>
        `;
    }).join('');

    element.querySelectorAll('[data-filter-label]').forEach(row => {
        const toggle = () => {
            const label = row.dataset.filterLabel;

            if (type === 'work') {
                activeWorkStatus =
                    activeWorkStatus === label
                        ? null
                        : label;
            } else {
                activeAllocation =
                    activeAllocation === label
                        ? null
                        : label;
            }

            updateDashboardFromFilters();
        };

        row.addEventListener('click', toggle);

        row.addEventListener('keydown', event => {
            if (
                event.key === 'Enter' ||
                event.key === ' '
            ) {
                event.preventDefault();
                toggle();
            }
        });
    });
}

/* =========================================================
   DATA QUALITY
========================================================= */

function renderQuality(summary) {
    const host = $('data-quality');

    if (!host) return;

    const rows = [
        ['Certification status', summary.certification_available],
        ['Billability status', summary.billability_available],
        ['Work status', summary.work_status_available],
        ['Allocation status', summary.allocation_available],
        ['Idle start date', summary.idle_date_available]
    ];

    host.innerHTML = rows.map(([name, available]) => `
        <div class="quality-row">
            <span>${esc(name)}</span>

            <span class="quality-state ${available ? 'available' : 'missing'}">
                ${available
                    ? '● Available'
                    : '● Not in workbook'}
            </span>
        </div>
    `).join('');
}

/* =========================================================
   MISSING EMPLOYEE DETAILS
========================================================= */

const missingDetailFields = [
    { label: 'Manager', keys: ['manager', 'manager_name'] },
    { label: 'Email', keys: ['email'] },
    { label: 'Department', keys: ['department'] },
    { label: 'Project', keys: ['project', 'mapped_to_project'] },
    { label: 'Location', keys: ['location', 'Location'] },
    { label: 'Contact Number', keys: ['contact_number', 'phone', 'mobile'] },
    { label: 'Technical Skills', keys: ['technical_skills', 'skills'] },
    { label: 'YOE', keys: ['yoe', 'YOE', 'years_of_experience'] },
    { label: 'DOJ DEP', keys: ['doj_dep', 'date_of_joining_dep'] },
    { label: 'Internal/External', keys: ['internal_external', 'employee_type'] },
    { label: 'Client Name', keys: ['client_name', 'client'] },
    { label: 'Certification', keys: ['certification', 'certification_name'] },
    { label: 'Profiles Uploaded', keys: ['profiles_uploaded'] },
    { label: 'Billable Status', keys: ['billable_status', 'billability_status'] },
    { label: 'BGV Status', keys: ['bgv_status', 'BGV Status'] }
];

function isMissingDetailValue(value) {
    const text = String(value ?? '')
        .trim()
        .toLowerCase();

    return !text || [
        'not provided',
        'not available',
        'n/a',
        'na',
        'none',
        'null',
        'nan',
        '-'
    ].includes(text);
}

function getMissingFields(employee) {
    return missingDetailFields
        .filter(field => {
            const key = field.keys.find(candidate =>
                Object.prototype.hasOwnProperty.call(
                    employee,
                    candidate
                )
            );

            return !key ||
                isMissingDetailValue(employee[key]);
        })
        .map(field => field.label);
}

function renderMissingEmployeeDetails() {
    const list = $('missing-details-list');
    const affectedCount = $('missing-employee-count');
    const missingCount = $('missing-field-count');
    const searchBox = $('missing-details-search');

    if (!list || !affectedCount || !missingCount) {
        return;
    }

    const affected = allEmployees
        .map(employee => ({
            employee,
            missing: getMissingFields(employee)
        }))
        .filter(item => item.missing.length > 0);

    affectedCount.textContent =
        affected.length.toLocaleString();

    missingCount.textContent =
        affected.reduce(
            (total, item) => total + item.missing.length,
            0
        ).toLocaleString();

    const query = (
        searchBox?.value || ''
    ).trim().toLowerCase();

    const filtered = affected.filter(({ employee }) => {
        const name = String(employee.name ?? '').toLowerCase();
        const id = String(employee.employee_id ?? '').toLowerCase();

        return !query ||
            name.includes(query) ||
            id.includes(query);
    });

    if (!filtered.length) {
        list.innerHTML = query
            ? '<div class="empty-state">No employees match your search.</div>'
            : '<div class="empty-state">No missing details found.</div>';

        return;
    }

    list.innerHTML = filtered.map(({ employee, missing }) => `
        <div class="missing-details-row">

            <div class="missing-details-employee">
                <strong>${esc(employee.name || 'Name not provided')}</strong>
                <span>${esc(employee.employee_id || 'Employee ID not provided')}</span>
            </div>

            <div class="missing-details-fields">
                ${missing.map(field => `
                    <span class="missing-field-tag">
                        ${esc(field)}
                    </span>
                `).join('')}
            </div>

            <div class="missing-details-total">
                ${missing.length}
                missing ${missing.length === 1 ? 'field' : 'fields'}
            </div>

        </div>
    `).join('');
}

/* =========================================================
   COLUMN FILTERS
========================================================= */

function buildColumnFilters() {
    const host = $('column-filters');

    if (!host) return;

    host.innerHTML = tableColumns.map(([key, label]) => `
        <select class="filter-control column-filter"
            data-key="${esc(key)}"
            aria-label="Filter ${esc(label)}">

            <option value="">All ${esc(label)}</option>

        </select>
    `).join('');

    host.querySelectorAll('select').forEach(select => {
        select.addEventListener(
            'change',
            updateDashboardFromFilters
        );
    });
}

function fillColumnFilters() {
    document.querySelectorAll('.column-filter').forEach(select => {
        const key = select.dataset.key;
        const selected = select.value;

        const label =
            tableColumns.find(column => column[0] === key)?.[1] || key;

        const values = [
            ...new Set(
                allEmployees
                    .map(employee =>
                        String(employee[key] ?? '').trim()
                    )
                    .filter(value =>
                        value &&
                        value.toLowerCase() !== 'not provided'
                    )
            )
        ].sort((a, b) =>
            a.localeCompare(
                b,
                undefined,
                {
                    numeric: true,
                    sensitivity: 'base'
                }
            )
        );

        select.innerHTML =
            `<option value="">All ${esc(label)}</option>` +
            values.map(value => `
                <option value="${esc(value)}">
                    ${esc(value)}
                </option>
            `).join('');

        if (values.includes(selected)) {
            select.value = selected;
        }
    });
}

/* =========================================================
   ACTIVE FILTER DETECTION
========================================================= */

function hasActiveFilters() {
    return Boolean(
        activeKpi ||
        activeLocation ||
        activeYoeRange ||
        activeBillability ||
        activeWorkStatus ||
        activeAllocation ||
        activeSkill ||
        selectedClient ||
        ($('search')?.value || '').trim() ||
        getActiveColumnFilters().length
    );
}

/* =========================================================
   EMPLOYEE DIRECTORY
========================================================= */

function renderEmployees() {
    const rows = filteredEmployees();

    displayedEmployees = rows;
    window.filteredEmployeeRows = rows;

    const resultCount = $('result-count');

    if (resultCount) {
        resultCount.textContent =
            `${rows.length.toLocaleString()} employees` +
            (hasActiveFilters() ? ' · filtered' : '');
    }

    const tableFoot = $('table-foot');

    if (tableFoot) {
        tableFoot.textContent =
            `Showing ${rows.length.toLocaleString()} of ` +
            `${allEmployees.length.toLocaleString()} employee records` +
            (activeKpi
                ? ` · KPI: ${activeKpi.replaceAll('_', ' ')}`
                : '') +
            (activeSkill
                ? ` · Skill: ${activeSkill}`
                : '') +
            (selectedClient
                ? ` · Client: ${selectedClient}`
                : '') +
            (activeLocation
                ? ` · Location: ${activeLocation}`
                : '') +
            (activeYoeRange
                ? ` · YOE: ${activeYoeRange}`
                : '') +
            (activeBillability
                ? ` · Billability: ${activeBillability}`
                : '') +
            (activeWorkStatus
                ? ` · Work status: ${activeWorkStatus}`
                : '') +
            (activeAllocation
                ? ` · Allocation: ${activeAllocation}`
                : '') +
            (getActiveColumnFilters().length
                ? ` · ${getActiveColumnFilters().length} column filter(s)`
                : '') +
            ($('search')?.value.trim()
                ? ' · Search active'
                : '') +
            ' · Missing values are shown as Not provided';
    }

    const body = $('employee-rows');

    if (!body) return;

    body.innerHTML = rows.length
        ? rows.map(employee => `
            <tr>
                ${tableColumns.map(([key]) => `
                    <td>
                        ${esc(employee[key] ?? 'Not provided') ||
                            'Not provided'}
                    </td>
                `).join('')}
            </tr>
        `).join('')
        : `
            <tr>
                <td colspan="${tableColumns.length}"
                    class="empty-state">
                    No employees match these filters.
                </td>
            </tr>
        `;
}

/* =========================================================
   DASHBOARD UPDATE — SINGLE SOURCE OF TRUTH
========================================================= */

function updateDashboardFromFilters() {

    /*
       KPI counts ignore the currently selected KPI card,
       but respect other active filters.
    */

    const kpiRows = filteredEmployees({
        kpi: true
    });

    metric('total', kpiRows.length);
    metric('total-employees', kpiRows.length);

    metric(
        'locations',
        countDistinctLocations(kpiRows)
    );

    metric(
        'certified',
        kpiRows.filter(isCertified).length,
        dashboardSummary.certification_available !== false
    );

    metric(
        'billable',
        kpiRows.filter(isBillable).length,
        dashboardSummary.billability_available !== false
    );

    metric(
        'non-billable',
        kpiRows.filter(isNonBillable).length,
        dashboardSummary.billability_available !== false
    );

    metric(
        'bgv-pending',
        kpiRows.filter(isBgvPending).length,
        dashboardSummary.bgv_status_available !== false
    );

    /*
       Faceted charts:
       Each chart ignores its own selected filter.
       All other filters continue to apply.
    */

    renderLocationChart(
        filteredEmployees({
            location: true
        })
    );

    renderYoeChart(
        filteredEmployees({
            yoe: true
        })
    );

    renderBillChart(
        filteredEmployees({
            billability: true
        })
    );

    renderTechnicalSkills(
        filteredEmployees({
            skill: true
        })
    );

    renderClientDistribution(
        filteredEmployees({
            client: true
        })
    );

    renderDist(
        'work-status',
        countByField(
            filteredEmployees({
                work: true
            }),
            WORK_FIELDS,
            true
        ),
        'work'
    );

    renderDist(
        'allocation-status',
        countByField(
            filteredEmployees({
                allocation: true
            }),
            ALLOCATION_FIELDS,
            true
        ),
        'allocation'
    );

    /* KPI card styling */

    document.querySelectorAll('[data-kpi]').forEach(card => {
        card.classList.toggle(
            'selected',
            card.dataset.kpi === activeKpi
        );
    });

    /* Employee table */

    renderEmployees();
}

/* =========================================================
   DASHBOARD REFRESH
========================================================= */

async function refresh() {
    if (busy) return;

    busy = true;

    try {
        hideError();

        const data = await api('/api/dashboard/overview');

        dashboardSummary = data.summary || {};
        allEmployees = data.employees || [];

        /* Data quality */

        renderQuality(dashboardSummary);

        /* Missing employee details */

        renderMissingEmployeeDetails();

        /* KPI footer information */

        const summary = dashboardSummary;

        if ($('certified-foot')) {
            $('certified-foot').textContent =
                summary.certification_available
                    ? `${summary.certification_not_completed ?? 0} not completed`
                    : 'Certification status not supplied';
        }

        if ($('billable-foot')) {
            $('billable-foot').textContent =
                summary.billability_available
                    ? 'Billability status based on active filters'
                    : 'Billability not supplied';
        }

        if ($('non-billable-foot')) {
            $('non-billable-foot').textContent =
                summary.billability_available
                    ? 'Click to view non-billable employees'
                    : 'Billability not supplied';
        }

        const bgvPendingFoot = $('bgv-pending-foot');
        if (bgvPendingFoot) {
            bgvPendingFoot.textContent = s.bgv_status_available
                ? 'BGV marked Pending'
                : 'BGV Status column not supplied';
        }

        // EMPLOYEES BY LOCATION
        drawChart(
            'locationChart',
            'bar',
            data.by_location.map(x => x.label),
            data.by_location.map(x => x.count)
        );

        // CERTIFICATION CHART
        const cert = data.by_certification.filter(
            x => x.label !== 'Not provided'
        );

        drawChart(
            'certChart',
            'doughnut',
            cert.map(x => x.label),
            cert.map(x => x.count)
        );

        const certLegend = $('cert-legend');

        if (certLegend) {
            certLegend.innerHTML = cert.length
                ? cert.slice(0, 4).map((x, i) => `
                    <span>
                        <i class="legend-dot" style="background:${palette[i]}"></i>
                        ${esc(x.label)} (${x.count})
                    </span>
                `).join('')
                : '<span>Certification status not provided in source</span>';
        }

        /* Column filters */

        if (!$('column-filters')?.children.length) {
            buildColumnFilters();
        }

        fillColumnFilters();

        /* Update all dashboard components */

        updateDashboardFromFilters();

        /* Workbook version */

        version = data.version;

        if ($('last-updated')) {
            $('last-updated').textContent =
                `Last read ${new Date().toLocaleTimeString()}`;
        }

    } catch (error) {
        showError(error.message);

    } finally {
        busy = false;
    }
}

/* =========================================================
   GLOBAL SEARCH
========================================================= */

$('search')?.addEventListener(
    'input',
    updateDashboardFromFilters
);

/* =========================================================
   KPI CARD FILTERS
========================================================= */

document.querySelectorAll('[data-kpi]').forEach(card => {

    const activate = () => {
        activeKpi =
            activeKpi === card.dataset.kpi
                ? null
                : card.dataset.kpi;

        updateDashboardFromFilters();

        if (activeKpi) {
            $('people')?.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    };

    card.addEventListener('click', activate);

    card.addEventListener('keydown', event => {
        if (
            event.key === 'Enter' ||
            event.key === ' '
        ) {
            event.preventDefault();
            activate();
        }
    });
});

/* =========================================================
   MISSING DETAILS SEARCH
========================================================= */

$('missing-details-search')?.addEventListener(
    'input',
    renderMissingEmployeeDetails
);

/* =========================================================
   CLEAR ALL FILTERS
========================================================= */

$('clear-filters')?.addEventListener(
    'click',
    () => {

        /* Reset every filter */

        activeKpi = null;
        activeLocation = null;
        activeYoeRange = null;
        activeBillability = null;
        activeWorkStatus = null;
        activeAllocation = null;
        activeSkill = '';
        selectedClient = '';

        /* Reset global search */

        if ($('search')) {
            $('search').value = '';
        }

        /* Reset column filters */

        document.querySelectorAll('.column-filter').forEach(select => {
            select.value = '';
        });

        /* Reset KPI styling */

        document.querySelectorAll('[data-kpi]').forEach(card => {
            card.classList.remove('selected');
        });

        /* Recalculate everything */

        updateDashboardFromFilters();

        /* Return to employee section */

        $('people')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }
);

/* =========================================================
   EXCEL EXPORT
========================================================= */

async function downloadEmployeesExcel() {
    const rows = window.filteredEmployeeRows || [];

    if (!rows.length) {
        showError('There are no employee rows to download.');
        return;
    }

    try {
        hideError();

        const response = await fetch(
            '/api/employees/export',
            {
                method: 'POST',

                headers: {
                    'Content-Type': 'application/json'
                },

                body: JSON.stringify({
                    rows
                })
            }
        );

        if (!response.ok) {
            const errorData = await response.json()
                .catch(() => ({}));

            throw new Error(
                errorData.detail || 'Excel export failed'
            );
        }

        const blob = await response.blob();

        const downloadUrl = URL.createObjectURL(blob);

        const link = document.createElement('a');

        link.href = downloadUrl;
        link.download = 'DEP_filtered_employees.xlsx';

        document.body.appendChild(link);

        link.click();

        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(downloadUrl);
        }, 1000);

    } catch (error) {
        showError(error.message);
    }
}

/* Support both export button IDs */

[
    'export-excel',
    'download-excel'
].forEach(id => {
    $(id)?.addEventListener(
        'click',
        downloadEmployeesExcel
    );
});

/* =========================================================
   REFRESH BUTTON
========================================================= */

$('refresh-dashboard')?.addEventListener(
    'click',
    refresh
);

/* =========================================================
   LOGOUT
========================================================= */

$('logout')?.addEventListener(
    'click',
    async () => {
        try {
            await fetch(
                '/api/auth/logout',
                {
                    method: 'POST'
                }
            );
        } finally {
            location.href = '/login';
        }
    }
);

/* =========================================================
   INITIAL SETUP
========================================================= */

buildColumnFilters();

/* =========================================================
   INITIAL LOAD
========================================================= */

refresh();

/* =========================================================
   AUTOMATIC WORKBOOK CHANGE DETECTION
   Checks the backend version every 10 seconds.
========================================================= */

setInterval(
    async () => {
        try {
            const data = await api('/api/dashboard/version');

            if (
                version !== null &&
                data.version !== version
            ) {
                await refresh();
            }

        } catch (error) {
            showError(error.message);
        }
    },
    10000
);