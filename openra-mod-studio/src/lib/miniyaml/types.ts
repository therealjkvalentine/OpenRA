export interface SourceLocation {
	filename: string;
	line: number;
}

export interface MiniYamlNode {
	key: string | null;
	value: string | null;
	comment: string | null;
	children: MiniYamlNode[];
	location: SourceLocation;
}
