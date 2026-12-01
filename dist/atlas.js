"use strict";

const {rows, state} = globalThis.CASEBOOK;
const geographic = rows.filter(row => row.group !== "special");
const labels = {theft:"Theft", vehicle:"Motor vehicle theft", burglary:"Burglary", robbery:"Robbery"};
const scopes = {
    all: geographic,
    chennai: geographic.filter(row => row.group === "chennai"),
    city: geographic.filter(row => row.group === "city" || row.group === "chennai"),
    district: geographic.filter(row => row.group === "district")
};
const byId = id => document.getElementById(id);
const integer = new Intl.NumberFormat("en-IN");
const decimal = new Intl.NumberFormat("en-IN", {minimumFractionDigits:1, maximumFractionDigits:1});
const ratioFormat = new Intl.NumberFormat("en-IN", {maximumFractionDigits:2});
const filter = {offence:"theft", scope:"all", measure:0, selected:2, expanded:false};

function element(tag, content, className) {
    const node = document.createElement(tag);
    if (content !== undefined) node.textContent = content;
    if (className) node.className = className;
    return node;
}

function rank(units, offence, index) {
    let previousValue;
    let position;
    return [...units].sort((a,b) => b[offence][index] - a[offence][index] || a.name.localeCompare(b.name))
        .map((row, rowIndex) => {
            const value = row[offence][index];
            if (previousValue !== value) position = rowIndex + 1;
            previousValue = value;
            return {row, value, position};
        });
}

function drawFingerprint() {
    const canvas = byId("print");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.translate(385, 214);
    ctx.rotate(-.26);
    for (let ridge = 0; ridge < 31; ridge++) {
        const radius = 10 + ridge * 5.35;
        const expansion = radius / 180;
        ctx.beginPath();
        for (let step = 0; step < 275; step++) {
            const angle = step / 275 * Math.PI * 2;
            const shape = radius * (1 + .18 * Math.sin(angle) + .075 * Math.sin(3 * angle + 1))
                + 1.5 * Math.sin(angle * 9 + ridge * .18);
            const x = shape * Math.cos(angle) + 47 * expansion;
            const y = shape * Math.sin(angle) * 1.23 + 27 * expansion;
            const gap = Math.cos(angle * 19 + ridge * 1.2) > .86 && ridge > 6;
            if (step === 0 || gap) ctx.moveTo(x,y);
            else ctx.lineTo(x,y);
        }
        ctx.lineWidth = 1.5 + (ridge % 3) * .33;
        ctx.strokeStyle = ridge % 7 === 0 ? "#793326a0" : "#46332b86";
        ctx.stroke();
    }
    ctx.restore();
}

function drawRankFigure() {
    const counts = rank(geographic, "theft", 0).slice(0, 4);
    const rates = rank(geographic, "theft", 1).slice(0, 4);
    [[counts,"countLeaders"], [rates,"rateLeaders"]].forEach(([items,id]) => {
        byId(id).replaceChildren(...items.map(({row,position}) => {
            const line = element("li", undefined, [2,50].includes(row.id) ? "emphasis" : "");
            line.append(element("strong", String(position)), element("span", row.name));
            return line;
        }));
    });
    const canvas = byId("rankLines");
    const redraw = () => {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.scale(dpr,dpr);
        counts.forEach(({row}, left) => {
            const right = rates.findIndex(item => item.row.id === row.id);
            if (right < 0) return;
            ctx.beginPath();
            ctx.moveTo(0, 19 + left * 38);
            ctx.bezierCurveTo(width * .4, 19 + left * 38, width * .6, 19 + right * 38, width, 19 + right * 38);
            ctx.strokeStyle = [2,50].includes(row.id) ? "#8b372f" : "#8e8273";
            ctx.lineWidth = [2,50].includes(row.id) ? 2.1 : 1.2;
            ctx.stroke();
        });
    };
    new ResizeObserver(redraw).observe(canvas);
    redraw();
}

function metric(label, value) {
    const wrapper = element("div");
    wrapper.append(element("dt", label), element("dd", value));
    return wrapper;
}

function composition(label, part, total) {
    const wrapper = element("div", undefined, "composition");
    const head = element("div");
    const percent = total > 0 ? 100 * part / total : null;
    head.append(element("span", label), element("strong", percent === null ? "—" : `${decimal.format(percent)}%`));
    const track = element("span", undefined, "track");
    track.setAttribute("aria-hidden", "true");
    const fill = element("i");
    fill.style.setProperty("--bar", `${percent ?? 0}%`);
    track.append(fill);
    wrapper.append(head,track);
    return wrapper;
}

function renderProfile(units) {
    const row = units.find(unit => unit.id === filter.selected);
    const [cases, rate] = row[filter.offence];
    const benchmark = state[filter.offence][1];
    const countRank = rank(units, filter.offence, 0).find(item => item.row.id === row.id).position;
    const rateRank = rank(units, filter.offence, 1).find(item => item.row.id === row.id).position;
    byId("profileCurrent").textContent = `${labels[filter.offence]} ranks #${countRank} by count and #${rateRank} per lakh in this comparison.`;
    byId("profileMetrics").replaceChildren(
        metric("Registered cases", integer.format(cases)),
        metric("Per lakh", decimal.format(rate)),
        metric("State rate multiple", `${ratioFormat.format(rate / benchmark)}×`)
    );
    byId("composition").replaceChildren(
        composition("Vehicle theft as a share of theft", row.vehicle[0], row.theft[0]),
        composition("Night burglary as a share of burglary", row.nightBurglary, row.burglary[0])
    );
}

function render() {
    const units = scopes[filter.scope];
    if (!units.some(row => row.id === filter.selected)) {
        filter.selected = rank(units, filter.offence, filter.measure)[0].row.id;
    }
    const list = byId("ranking");
    const picker = byId("jurisdiction");
    picker.replaceChildren(...[...units].sort((a,b) => a.name.localeCompare(b.name)).map(row => new Option(row.name,row.id)));
    picker.value = filter.selected;
    const ranking = rank(units, filter.offence, filter.measure);
    const max = ranking[0].value || 1;
    const visible = filter.expanded ? ranking : ranking.slice(0, 8);
    const format = filter.measure === 0 ? integer : decimal;
    const unitName = filter.measure === 0 ? "registered cases" : "cases per lakh";
    byId("rankingTitle").textContent = `${labels[filter.offence]} ranking`;
    byId("rankingNote").textContent = `Showing ${visible.length} of ${ranking.length} · Tamil Nadu benchmark: ${decimal.format(state[filter.offence][1])} per lakh`;
    byId("unitLabel").textContent = filter.measure === 0 ? "CASES" : "PER LAKH";
    list.replaceChildren(...visible.map(({row,value,position}) => {
        const li = element("li");
        const button = element("button");
        button.type = "button";
        button.dataset.unit = row.id;
        button.setAttribute("aria-label", `Rank ${position}, ${row.name}, ${format.format(value)} ${unitName}`);
        button.setAttribute("aria-pressed", String(row.id === filter.selected));
        const track = element("span", undefined, "track");
        const fill = element("i");
        fill.style.setProperty("--bar", `${100 * value / max}%`);
        track.append(fill);
        button.append(element("span", String(position), "position"), element("span", row.name), track, element("strong", format.format(value), "value"));
        li.append(button);
        return li;
    }));
    const expand = byId("showAll");
    expand.hidden = ranking.length <= 8;
    expand.setAttribute("aria-expanded", String(filter.expanded));
    expand.textContent = filter.expanded ? "Show top eight" : "Show all jurisdictions";
    renderProfile(units);
}

function selectJurisdiction(id) {
    filter.selected = id;
    byId("jurisdiction").value = id;
    byId("ranking").querySelectorAll("button").forEach(button =>
        button.setAttribute("aria-pressed", String(Number(button.dataset.unit) === id)));
    renderProfile(scopes[filter.scope]);
}

byId("offence").addEventListener("change", event => {
    filter.offence = event.target.value;
    render();
});
byId("scope").addEventListener("change", event => {
    filter.scope = event.target.value;
    filter.expanded = false;
    render();
});
document.querySelectorAll('input[name="measure"]').forEach(input =>
    input.addEventListener("change", () => {
        filter.measure = input.value === "rate" ? 1 : 0;
        render();
    }));
byId("jurisdiction").addEventListener("change", event => selectJurisdiction(Number(event.target.value)));
byId("ranking").addEventListener("click", event => {
    const button = event.target.closest("button[data-unit]");
    if (button) selectJurisdiction(Number(button.dataset.unit));
});
byId("showAll").addEventListener("click", () => {
    filter.expanded = !filter.expanded;
    render();
});
drawFingerprint();
drawRankFigure();
render();
