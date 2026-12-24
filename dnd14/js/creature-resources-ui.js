import {CreatureResources, RECOVERY} from "./creature-resources.js";

function getButton (label, fn) {
	const button = document.createElement("button");
	button.type = "button";
	button.className = "ve-btn ve-btn-default ve-btn-xs";
	button.textContent = label;
	if (fn) button.addEventListener("click", fn);
	return button;
}

function getNumber (value, label, min = 1, max = 9999) {
	const input = document.createElement("input");
	input.type = "number";
	input.className = "ve-form-control ve-input-sm";
	input.min = min;
	input.max = max;
	input.value = value;
	input.setAttribute("aria-label", label);
	input.title = label;
	input.style.width = "5rem";
	return input;
}

export function openResourceEditor ({resources, onSave, isBuilder = false}) {
	const {eleModalInner, eleModalFooter, doClose} = UiUtil.getShowModal({
		title: isBuilder ? "Usos de la criatura" : "Editar usos de esta fila",
		hasFooter: true,
		isUncappedHeight: true,
	});
	const form = document.createElement("form");
	const help = document.createElement("p");
	help.textContent = isBuilder
		? "Se detectan los usos de la ficha. Modifica el máximo o la recuperación, o añade un recurso. Solo se guardan las diferencias."
		: "Los cambios afectan solo a esta criatura. Ocultar conserva los usos restantes.";
	form.append(help);
	const rows = new Map();
	const addRow = resource => {
		const row = document.createElement("div");
		row.className = "ve-flex-v-center ve-flex-wrap ve-mb-2 ve-gapped";
		const name = document.createElement("input");
		name.className = "ve-form-control ve-input-sm ve-flex-1";
		name.placeholder = "Nombre del recurso";
		name.setAttribute("aria-label", "Nombre del recurso");
		name.value = resource.name;
		name.required = true;
		name.pattern = ".*\\S.*";
		name.style.minWidth = "10rem";
		const max = getNumber(resource.max, "Máximo");
		max.required = true;
		const current = getNumber(resource.current, "Disponibles", 0, resource.max);
		current.required = true;
		const recovery = document.createElement("select");
		recovery.className = "ve-form-control ve-input-sm ve-w-auto";
		recovery.setAttribute("aria-label", "Recuperación");
		Object.entries(RECOVERY).forEach(([key, label]) => recovery.add(new Option(label, key)));
		recovery.value = CreatureResources.normalizeRecovery(resource.recovery);
		const threshold = getNumber(resource.threshold ?? 6, "Resultado mínimo en 1d6", 2, 6);
		const sync = () => {
			threshold.hidden = threshold.disabled = recovery.value !== "dice";
			threshold.required = !threshold.hidden;
			current.max = max.value;
			if (current.valueAsNumber > max.valueAsNumber) current.value = max.value;
		};
		max.addEventListener("input", sync);
		recovery.addEventListener("change", sync);
		sync();
		const hidden = document.createElement("input");
		hidden.type = "checkbox";
		hidden.checked = !!resource.hidden;
		const label = document.createElement("label");
		label.append(hidden, " Ocultar");
		row.append(name);
		if (!isBuilder) row.append(current, " / ");
		row.append(max, recovery, threshold, label);
		if (resource.id.startsWith("custom:")) {
			row.append(getButton("Quitar", () => {
				rows.delete(row);
				row.remove();
			}));
		}
		rows.set(row, () => {
			const out = {id: resource.id, name: name.value.trim(), max: max.valueAsNumber, recovery: recovery.value};
			if (hidden.checked) out.hidden = true;
			if (!threshold.disabled) out.threshold = threshold.valueAsNumber;
			if (isBuilder) return out;
			out.current = current.valueAsNumber;
			if (out.recovery === "dice" && !out.current && !out.hidden && resource.pending) out.pending = true;
			if (out.recovery === "dice" && resource.roll != null) out.roll = resource.roll;
			return out;
		});
		form.append(row);
	};
	resources.forEach(addRow);
	form.addEventListener("submit", evt => {
		evt.preventDefault();
		onSave([...rows.values()].map(read => read()));
		doClose(true);
	});
	eleModalInner.append(form);
	eleModalFooter.append(getButton("Añadir recurso", () => addRow({
		id: `custom:${CryptUtil.uid()}`, name: "", current: 1, max: 1, recovery: "manual",
	})), getButton("Guardar", () => form.requestSubmit()), getButton("Cancelar", () => doClose(false)));
}

export function getBuilderResourceButton (state, cb) {
	return getButton("Configurar usos", () => {
		const detected = CreatureResources.detect(state);
		openResourceEditor({
			resources: CreatureResources.getDefinitions(state),
			isBuilder: true,
			onSave: rows => {
				const changes = rows.filter(row => !detected.some(it => it.id === row.id && it.name === row.name && it.max === row.max && it.recovery === row.recovery && it.threshold === row.threshold && !row.hidden));
				if (changes.length) state.salixResources = changes;
				else delete state.salixResources;
				cb();
			},
		});
	});
}

export function getRestButton (tracker) {
	const button = getButton("Descanso", () => {
		const {eleModalInner, doClose} = UiUtil.getShowModal({title: "Recuperar usos de todos los aliados y enemigos"});
		for (const [event, title] of [["short", "Descanso corto"], ["long", "Descanso largo (incluye corto y diarios)"]]) {
			const count = tracker._state.rows.filter(({entity}) => entity.resources?.some(it => CreatureResources.rest([it], event)[0].current > it.current)).length;
			const btn = getButton(`${title} · ${count} criaturas`, () => {
				tracker._state.rows = tracker._state.rows.map(row => row.entity.resources
					? {...row, entity: {...row.entity, resources: CreatureResources.rest(row.entity.resources, event)}}
					: row);
				doClose(true);
			});
			btn.disabled = !count;
			btn.classList.add("ve-mb-2", "ve-w-100");
			eleModalInner.append(btn);
		}
	});
	button.title = "Descanso corto o largo para todas las criaturas";
	return button;
}

// A long press can synthesize both a context menu and a click. Only count it once.
export function bindResourceCounter (button, adjust) {
	let timer;
	let suppressClick = false;
	const cancel = () => clearTimeout(timer);
	button.addEventListener("pointerdown", evt => {
		suppressClick = false;
		if (evt.pointerType === "mouse" || evt.button !== 0) return;
		timer = setTimeout(() => {
			suppressClick = true;
			adjust(1);
		}, 550);
	});
	for (const type of ["pointerup", "pointercancel", "pointerleave"]) button.addEventListener(type, cancel);
	button.addEventListener("contextmenu", evt => {
		evt.preventDefault();
		cancel();
		if (!suppressClick) adjust(1);
		suppressClick = true;
	});
	button.addEventListener("click", evt => {
		if (!suppressClick || !evt.detail) adjust(evt.shiftKey ? 1 : -1);
		suppressClick = false;
	});
}

export function renderRowResources ({comp, wrpRow, wrpLhs, mon}) {
	const panel = document.createElement("div");
	panel.className = "dm-init__resources";
	const counters = document.createElement("div");
	const alerts = document.createElement("div");
	const toggle = getButton("▸", () => {
		counters.hidden = !counters.hidden;
		toggle.textContent = counters.hidden ? "▸" : "▾";
		toggle.setAttribute("aria-expanded", String(!counters.hidden));
	});
	toggle.title = "Usos de la criatura";
	toggle.setAttribute("aria-label", toggle.title);
	toggle.setAttribute("aria-expanded", "false");
	counters.hidden = true;
	wrpLhs.prepend(toggle);
	const flag = wrpLhs.querySelector(".dm-init__row-btn-flag");
	if (flag) {
		flag.title += " · Mayús + clic para editar usos";
		flag.addEventListener("click", evt => {
			if (!evt.shiftKey) return;
			evt.stopImmediatePropagation();
			openEditor();
		}, true);
	}
	panel.append(alerts, counters);
	wrpRow.append(panel);

	const update = (id, fn) => {
		comp._state.resources = comp._state.resources.map(it => it.id === id ? fn(it) : it);
	};
	const openEditor = () => openResourceEditor({
		resources: comp._state.resources ?? [],
		onSave: rows => comp._state.resources = rows,
	});
	const edit = getButton("Editar usos", openEditor);
	const buttons = new Map();
	const render = () => {
		const resources = comp._state.resources || [];
		toggle.hidden = panel.hidden = !resources.length;
		alerts.replaceChildren();
		const visible = resources.filter(it => !it.hidden);
		for (const resource of visible) {
			const {id, name, current, max, recovery, threshold, pending, roll} = resource;
			if (!buttons.has(id)) {
				const button = getButton("");
				bindResourceCounter(button, delta => update(id, it => CreatureResources.adjust(it, delta)));
				const label = document.createElement("span");
				const wrapper = document.createElement("span");
				wrapper.className = "ve-flex-v-center";
				label.className = "ve-mr-2";
				wrapper.append(label, button);
				buttons.set(id, {wrapper, button, label});
				counters.insertBefore(wrapper, counters.contains(edit) ? edit : null);
			}
			const {label, button} = buttons.get(id);
			const frequency = recovery === "dice" ? `Recarga ${threshold}–6` : RECOVERY[CreatureResources.normalizeRecovery(recovery)];
			label.textContent = name;
			button.textContent = `${current}/${max}`;
			button.title = `${frequency}. Clic para gastar, clic derecho o pulsación larga para recuperar. Mayús + Intro para recuperar.`;
			button.setAttribute("aria-label", `${name}, ${current} de ${max}. ${button.title}`);
			button.classList.toggle("ve-btn-danger", !current);
			button.classList.toggle("ve-btn-default", !!current);

			if (pending) {
				const alert = document.createElement("div");
				alert.className = "ve-flex-v-center ve-flex-wrap ve-gapped";
				alert.setAttribute("role", "status");
				alert.append(`${name} · ${frequency} `, getButton("Tirar 1d6", () => {
					const result = RollerUtil.randomise(6);
					update(id, it => CreatureResources.resolve(it, result));
				}), getButton("Recargado", () => update(id, it => CreatureResources.resolve(it, true))),
				getButton("Sigue gastado", () => update(id, it => CreatureResources.resolve(it, false))));
				alerts.append(alert);
			} else if (typeof roll === "number" && comp._state.isActive) {
				alerts.append(`${name} · 1d6: ${roll} · ${roll >= threshold ? "Recargado" : "Sigue gastado"} `);
			}
		}

		for (const [id, meta] of buttons) {
			if (visible.some(it => it.id === id)) continue;
			meta.wrapper.remove();
			buttons.delete(id);
		}
		if (!counters.contains(edit)) counters.append(edit);
	};
	comp._addHookBase("resources", render);
	comp._addHookBase("isActive", render);
	render();
	if (mon) {
		const saved = comp._state.resources ?? [];
		const ids = new Set(saved.map(it => it.id));
		const missing = CreatureResources.getDefinitions(mon).filter(it => !ids.has(it.id));
		if (missing.length) comp._state.resources = [...saved, ...CreatureResources.create(missing)];
	}
}
