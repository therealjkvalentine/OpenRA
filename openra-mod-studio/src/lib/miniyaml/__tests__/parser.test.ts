import { describe, it, expect } from 'vitest';
import { parseMiniYaml, findNode, getNodeValue } from '../parser';

describe('MiniYaml Parser', () => {
	it('parses simple key: value', () => {
		const nodes = parseMiniYaml('Name: Heavy Tank\n');
		expect(nodes).toHaveLength(1);
		expect(nodes[0].key).toBe('Name');
		expect(nodes[0].value).toBe('Heavy Tank');
	});

	it('parses key with no value', () => {
		const nodes = parseMiniYaml('HTNK:\n');
		expect(nodes).toHaveLength(1);
		expect(nodes[0].key).toBe('HTNK');
		expect(nodes[0].value).toBeNull();
	});

	it('parses nested children (tab indented)', () => {
		const yaml = 'Parent:\n\tChild1: val1\n\tChild2: val2\n';
		const nodes = parseMiniYaml(yaml);
		expect(nodes).toHaveLength(1);
		expect(nodes[0].key).toBe('Parent');
		expect(nodes[0].children).toHaveLength(2);
		expect(nodes[0].children[0].key).toBe('Child1');
		expect(nodes[0].children[0].value).toBe('val1');
	});

	it('parses nested children (space indented)', () => {
		const yaml = 'Parent:\n    Child1: val1\n    Child2: val2\n';
		const nodes = parseMiniYaml(yaml);
		expect(nodes).toHaveLength(1);
		expect(nodes[0].children).toHaveLength(2);
	});

	it('parses two levels of nesting', () => {
		const yaml = 'A:\n\tB:\n\t\tC: deep\n';
		const nodes = parseMiniYaml(yaml);
		expect(nodes[0].children[0].children[0].key).toBe('C');
		expect(nodes[0].children[0].children[0].value).toBe('deep');
	});

	it('parses Inherits syntax', () => {
		const yaml = 'HTNK:\n\tInherits: ^Tank\n\tInherits@2: ^Selectable\n';
		const nodes = parseMiniYaml(yaml);
		const children = nodes[0].children;
		expect(children[0].key).toBe('Inherits');
		expect(children[0].value).toBe('^Tank');
		expect(children[1].key).toBe('Inherits@2');
		expect(children[1].value).toBe('^Selectable');
	});

	it('parses removal operator (- prefix)', () => {
		const yaml = 'HTNK:\n\t-Health:\n';
		const nodes = parseMiniYaml(yaml);
		expect(nodes[0].children[0].key).toBe('-Health');
	});

	it('parses escaped hash in value', () => {
		const yaml = 'Color: \\#FF0000\n';
		const nodes = parseMiniYaml(yaml);
		expect(nodes[0].value).toBe('#FF0000');
	});

	it('parses inline comment', () => {
		const yaml = 'Cost: 1000 #expensive\n';
		const nodes = parseMiniYaml(yaml);
		expect(nodes[0].key).toBe('Cost');
		expect(nodes[0].value).toBe('1000');
	});

	it('throws on bad indent (skipping levels)', () => {
		const yaml = 'A:\n\t\t\tC: bad\n';
		expect(() => parseMiniYaml(yaml)).toThrow('Bad indent');
	});

	it('parses multiple top-level nodes', () => {
		const yaml = 'HTNK:\n\tCost: 1000\nMTNK:\n\tCost: 850\n';
		const nodes = parseMiniYaml(yaml);
		expect(nodes).toHaveLength(2);
		expect(nodes[0].key).toBe('HTNK');
		expect(nodes[1].key).toBe('MTNK');
	});

	it('handles complex real-world pattern', () => {
		const yaml = [
			'V2RL:',
			'\tInherits: ^Vehicle',
			'\tBuildable:',
			'\t\tQueue: Vehicle',
			'\t\tPrerequisites: dome, ~vehicles.soviet, ~techlevel.medium',
			'\tValued:',
			'\t\tCost: 900',
		].join('\n') + '\n';

		const nodes = parseMiniYaml(yaml);
		expect(nodes).toHaveLength(1);
		const v2rl = nodes[0];
		expect(v2rl.key).toBe('V2RL');

		const buildable = findNode(v2rl.children, 'Buildable');
		expect(buildable).toBeDefined();
		expect(getNodeValue(buildable!.children, 'Queue')).toBe('Vehicle');
		expect(getNodeValue(buildable!.children, 'Prerequisites')).toBe('dome, ~vehicles.soviet, ~techlevel.medium');

		const valued = findNode(v2rl.children, 'Valued');
		expect(valued).toBeDefined();
		expect(getNodeValue(valued!.children, 'Cost')).toBe('900');
	});

	it('handles findNode and getNodeValue helpers', () => {
		const nodes = parseMiniYaml('A: 1\nB: 2\nC: 3\n');
		expect(getNodeValue(nodes, 'B')).toBe('2');
		expect(getNodeValue(nodes, 'D')).toBeNull();
		expect(findNode(nodes, 'A')?.value).toBe('1');
	});
});
