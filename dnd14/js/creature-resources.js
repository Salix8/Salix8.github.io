export const RECOVERY = {
	short: "Descanso corto",
	shortOne: "+1 en descanso corto, todos en largo",
	long: "Descanso largo",
	turn: "Inicio del turno",
	manual: "Manual",
	dice: "Recarga con 1d6",
};

const FREQUENCIES = {daily: "long", rest: "short", restLong: "long", weekly: "manual", monthly: "manual", yearly: "manual", recharge: "dice"};

function getNamedLimit (name) {
	const rest = name.match(/\(recharges (?:on|after) (?:a )?(short or long|short|long) rest\)/i);
	if (rest) return {name: name.replace(rest[0], "").trim(), max: 1, recovery: /^short/i.test(rest[1]) ? "short" : "long"};

	const manual = name.match(/\((\d+),\s*(recarga en \d+d\d+ días?)\)/i);
	if (manual) return {name: name.replace(manual[0], `· ${manual[2]}`), max: Number(manual[1]), recovery: "manual"};
	const recharge = name.match(/\{@recharge(?:\s+([2-6]))?(?:\|[^}]*)?\}|\((?:recarga|recharge)\s+([2-6])(?:\s*[-–—]\s*6)?\)/i);
	if (recharge) return {name: name.replace(recharge[0], "").trim(), max: 1, recovery: "dice", threshold: Number(recharge[1] || recharge[2] || 6)};

	const limit = name.match(/\(\s*(\d+)(?: usos compartidos)?\s*\/\s*(day|día|dia|short rest|long rest|descanso corto|descanso largo|rest|descanso|turn|turno|sr|lr)\s*\)/i);
	if (!limit) return null;
	const unit = limit[2].toLowerCase();
	const recovery = /^(day|día|dia|lr)$|long|largo/.test(unit) ? "long" : /turn/.test(unit) ? "turn" : "short";
	return {name: name.replace(limit[0], "").trim(), max: Number(limit[1]), recovery};
}

function getResourceLabel (name) {
	return name.replace(/\{@(spell|classFeature|subclassFeature) ([^}]+)\}/gi, (match, tag, body) => {
		const parts = body.split("|");
		const index = {spell: 2, classfeature: 5, subclassfeature: 7}[tag.toLowerCase()];
		return parts[index] || parts[0];
	}).trim();
}

function mergeUsageTables (resources, tables) {
	for (const table of tables) {
		if (!/^usos$/i.test(table.colLabels?.[1])) continue;
		for (const [raw, boxes, unit] of table.rows || []) {
			if (typeof raw !== "string" || !/^☐+$/.test(boxes)) continue;
			const name = getResourceLabel(raw).replace(/\s*\(\+1 con SR\)$/i, "");
			const existing = resources.find(it => it.name === name || it.name.startsWith(`${name} · `) || name.startsWith(`${it.name} / `));
			const recovery = {SR: "short", LR: "long"}[unit];
			if (!recovery) continue;
			const isPartial = unit === "LR" && /\(\+1 con SR\)$/i.test(raw);
			if (existing) {
				if (isPartial) existing.recovery = "shortOne";
				continue;
			}
			resources.push({id: `table:${name}`, name, max: boxes.length, recovery: isPartial ? "shortOne" : recovery});
		}
	}
}

function getSpellName (spell) {
	const raw = typeof spell === "string" ? spell : spell?.entry;
	if (typeof raw !== "string") return null;
	return raw.replace(/\{@spell ([^|}]+)(?:\|[^|}]*)?(?:\|([^}]*))?\}/gi, (m, name, display) => display || name).trim();
}

export class CreatureResources {
	static detect (mon) {
		const out = [];
		if (!mon) return out;
		const add = (id, name, max, recovery, threshold) => {
			if (!Number.isSafeInteger(max) || max <= 0 || !name) return;
			out.push({id, name, max, recovery, ...(threshold ? {threshold} : {})});
		};

		const blocks = mon.spellcasting || [];
		blocks.forEach((block, ix) => {
			const prefix = blocks.length > 1 ? `${block.name || "Magia"} (${ix + 1}) · ` : "";
			for (const [level, group] of Object.entries(block.spells || {})) {
				if (!Number(level) || !group?.slots) continue;
				add(`slots:${ix}:${level}`, `${prefix}Nivel ${level}`, group.slots, group.lower != null || /pact magic|magia de pacto/i.test(block.name) ? "short" : "long");
			}
			for (const [prop, recovery] of Object.entries(FREQUENCIES)) {
				for (const [key, spells] of Object.entries(block[prop] || {})) {
					if (!/^\d+e?$/.test(key) || !Array.isArray(spells)) continue;
					const n = parseInt(key, 10);
					const names = spells.map(getSpellName).filter(Boolean);
					const groups = key.endsWith("e") ? names : [names.join(", ")];
					groups.forEach(name => {
						if (!name) return;
						add(`spell:${ix}:${prop}:${key}:${name}`, prefix + name, recovery === "dice" ? 1 : n, recovery, recovery === "dice" ? n : null);
					});
				}
			}
		});

		const tables = [];
		for (const prop of ["trait", "action", "bonus", "reaction", "legendary", "mythic", "variant"]) {
			for (const entry of mon[prop] || []) {
				if (Array.isArray(entry?.entries)) tables.push(...entry.entries.filter(it => it?.type === "table"));
				if (!entry?.name) continue;
				const limit = getNamedLimit(getResourceLabel(entry.name));
				if (!limit) continue;
				add(`${prop}:${entry.name}`, limit.name, limit.max, limit.recovery, limit.threshold);
			}
		}
		mergeUsageTables(out, tables);
		if (mon.legendary?.length || mon.legendaryActions || blocks.some(it => it.legendary)) {
			add("legendary", "Acciones legendarias", mon.legendaryActions ?? 3, "turn");
		}
		return out;
	}

	static getDefinitions (mon) {
		const detected = this.detect(mon);
		const overrides = new Map((mon?.salixResources || []).map(it => [it.id, it]));
		const merged = detected.map(it => overrides.get(it.id) ?? it);
		const ids = new Set(detected.map(it => it.id));
		return [...merged, ...[...overrides.values()].filter(it => !ids.has(it.id))];
	}

	static normalizeRecovery (recovery) {
		return recovery === "day" ? "long" : recovery;
	}

	static create (definitions) {
		return definitions.map(({id, name, max, recovery, threshold, hidden}) => ({
			id,
			name,
			max,
			recovery: this.normalizeRecovery(recovery),
			current: max,
			...(recovery === "dice" ? {threshold: threshold ?? 6} : {}),
			...(hidden ? {hidden: true} : {}),
		}));
	}

	static adjust (resource, delta) {
		const current = Math.max(0, Math.min(resource.max, resource.current + delta));
		return {...resource, current, pending: current > 0 ? false : resource.pending};
	}

	static rest (resources, event) {
		return resources.map(it => {
			if (event === "short" && it.recovery === "shortOne") return this.adjust(it, 1);
			if (this.normalizeRecovery(it.recovery) === event || (event === "long" && ["short", "shortOne"].includes(it.recovery))) return {...it, current: it.max};
			return it;
		});
	}

	static startTurn (entity, round) {
		if (!entity.resources?.length || entity.resourceRound >= round) return;
		entity.resourceRound = round;
		entity.resources = this.rest(entity.resources, "turn").map(it => {
			if (it.recovery !== "dice" || it.current || it.hidden) return it;
			return {...it, pending: true, roll: null};
		});
	}

	static resolve (resource, result) {
		if (!resource.pending) return resource;
		const success = result === true || (typeof result === "number" && result >= resource.threshold);
		return {...resource, current: success ? resource.max : 0, pending: false, roll: result};
	}
}
