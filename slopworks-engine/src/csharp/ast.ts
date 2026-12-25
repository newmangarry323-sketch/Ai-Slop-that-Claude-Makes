// The shape of a parsed C# file. Every node remembers where it came from, so
// errors and stack traces can point at the right line.

export interface Diagnostic {
  file: string; line: number; col: number; length: number;
  code: string; message: string; severity: 'error' | 'warning';
}

/** Where a node starts, and the offset where it ends. */
export interface At { line: number; col: number; start: number; end: number }

export type TypeNode =
  | { k: 'tname'; name: string; args: TypeNode[]; qual?: TypeNode; at: At }
  | { k: 'tarray'; elem: TypeNode; rank: number; at: At }
  | { k: 'tnullable'; elem: TypeNode; at: At }
  | { k: 'ttuple'; items: { type: TypeNode; name?: string }[]; at: At };

export type LitType = 'int' | 'uint' | 'long' | 'ulong' | 'float' | 'double' | 'string' | 'char' | 'bool' | 'null';

export interface Arg { name?: string; mode?: 'ref' | 'out' | 'in'; e: Expr; decl?: { type: TypeNode | null; name: string } }
export interface InitItem { name?: string; index?: Expr[]; value: Expr; at: At }
export interface LambdaParam { name: string; type?: TypeNode; mode?: string; at: At }
export interface SwitchArm { p: Pattern; when?: Expr; value: Expr; at: At }

export type Expr = { at: At } & (
  | { k: 'lit'; type: LitType; value: unknown }
  | { k: 'interp'; parts: (string | { e: Expr; align?: Expr; format?: string })[] }
  | { k: 'name'; name: string; targs?: TypeNode[] }
  | { k: 'type'; type: TypeNode }
  | { k: 'member'; obj: Expr; name: string; targs?: TypeNode[]; cond: boolean; nameAt: At }
  | { k: 'index'; obj: Expr; args: Arg[]; cond: boolean }
  | { k: 'call'; fn: Expr; args: Arg[] }
  | { k: 'new'; type: TypeNode | null; args: Arg[]; init?: InitItem[]; collection?: boolean }
  | { k: 'newarr'; elem: TypeNode | null; rank: number; sizes: Expr[]; init?: Expr }
  | { k: 'arrinit'; items: Expr[] }
  | { k: 'un'; op: string; e: Expr }
  | { k: 'inc'; op: '++' | '--'; prefix: boolean; e: Expr }
  | { k: 'bin'; op: string; l: Expr; r: Expr }
  | { k: 'assign'; op: string; l: Expr; r: Expr }
  | { k: 'cond'; c: Expr; a: Expr; b: Expr }
  | { k: 'cast'; type: TypeNode; e: Expr }
  | { k: 'is'; e: Expr; p: Pattern }
  | { k: 'as'; e: Expr; type: TypeNode }
  | { k: 'lambda'; params: LambdaParam[]; body: Expr | Block }
  | { k: 'typeof'; type: TypeNode }
  | { k: 'nameof'; e: Expr }
  | { k: 'default'; type: TypeNode | null }
  | { k: 'this' } | { k: 'base' }
  | { k: 'switchx'; e: Expr; arms: SwitchArm[] }
  | { k: 'throwx'; e: Expr }
  | { k: 'tuple'; items: { name?: string; e: Expr }[] }
  | { k: 'declx'; type: TypeNode | null; names: string[] }
  | { k: 'fromend'; e: Expr }
  | { k: 'range'; a?: Expr; b?: Expr });

export type Pattern = { at: At } & (
  | { k: 'pconst'; e: Expr }
  | { k: 'ptype'; type: TypeNode; name?: string }
  | { k: 'pvar'; name: string }
  | { k: 'pdiscard' }
  | { k: 'prel'; op: string; e: Expr }
  | { k: 'pnot'; p: Pattern }
  | { k: 'pbin'; op: 'and' | 'or'; l: Pattern; r: Pattern }
  | { k: 'pprop'; type?: TypeNode; props: { name: string; p: Pattern }[]; name?: string }
  /** `(0, var y)`: the parts of a tuple or of something with Deconstruct. */
  | { k: 'ppos'; type?: TypeNode; items: Pattern[]; name?: string });

export interface Declarator { name: string; init?: Expr; at: At }
export type Block = { k: 'block'; stmts: Stmt[]; at: At };

export type Stmt = { at: At } & (
  | { k: 'block'; stmts: Stmt[] }
  | { k: 'local'; type: TypeNode | null; isConst: boolean; decls: Declarator[] }
  | { k: 'expr'; e: Expr }
  | { k: 'if'; c: Expr; then: Stmt; else?: Stmt }
  | { k: 'while'; c: Expr; body: Stmt }
  | { k: 'do'; body: Stmt; c: Expr }
  | { k: 'for'; init: Stmt[]; c?: Expr; step: Expr[]; body: Stmt }
  | { k: 'foreach'; type: TypeNode | null; names: string[]; e: Expr; body: Stmt }
  | { k: 'switch'; e: Expr; sections: { labels: { p: Pattern | null; when?: Expr }[]; body: Stmt[]; at: At }[] }
  | { k: 'break' } | { k: 'continue' }
  | { k: 'return'; e?: Expr }
  | { k: 'throw'; e?: Expr }
  | { k: 'try'; body: Block; catches: { type?: TypeNode; name?: string; when?: Expr; body: Block; at: At }[]; fin?: Block }
  | { k: 'yield'; e?: Expr }
  | { k: 'using'; decl?: Stmt; e?: Expr; body?: Stmt }
  | { k: 'localfn'; fn: MethodDecl }
  | { k: 'empty' });

export interface Attr { name: string; qual?: TypeNode; args: { name?: string; e: Expr }[]; at: At }
export interface Param { name: string; type: TypeNode; mode?: 'ref' | 'out' | 'in' | 'params' | 'this'; def?: Expr; at: At }
export interface TParam { name: string; constraints: TypeNode[] }
interface MemberBase { mods: string[]; attrs: Attr[]; doc?: string; at: At }

export type FieldDecl = MemberBase & { k: 'field'; type: TypeNode; decls: Declarator[]; isEvent: boolean };
export interface Accessor { mods: string[]; body: Block | Expr | null; at: At }
export type PropDecl = MemberBase & {
  k: 'prop'; type: TypeNode; name: string; params?: Param[]; isEvent?: boolean; iface?: TypeNode;
  get?: Accessor; set?: Accessor; init?: Expr;
};
export type MethodDecl = MemberBase & {
  k: 'method'; ret: TypeNode; name: string; tparams: TParam[]; params: Param[]; body: Block | Expr | null; iface?: TypeNode;
};
export type CtorDecl = MemberBase & { k: 'ctor'; name: string; params: Param[]; chain?: { kind: 'base' | 'this'; args: Arg[] }; body: Block | Expr | null };
export type OperatorDecl = MemberBase & { k: 'operator'; op: string; ret: TypeNode; params: Param[]; body: Block | Expr | null };
export type EnumMember = MemberBase & { k: 'enumm'; name: string; value?: Expr };
export type NestedType = MemberBase & { k: 'typedecl'; decl: TypeDecl };
export type Member = FieldDecl | PropDecl | MethodDecl | CtorDecl | OperatorDecl | EnumMember | NestedType;

export interface TypeDecl {
  kind: 'class' | 'struct' | 'interface' | 'enum' | 'delegate';
  name: string; ns: string; mods: string[]; attrs: Attr[]; doc?: string;
  tparams: TParam[]; bases: TypeNode[]; members: Member[];
  /** For delegates. */
  ret?: TypeNode; params?: Param[];
  at: At;
}

export interface CompilationUnit { file: string; usings: { name: string; alias?: string; isStatic: boolean; /** The namespace it is written in. */ ns: string; at: At }[]; types: TypeDecl[] }
