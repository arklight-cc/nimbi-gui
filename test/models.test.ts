import { describe, expect, it } from 'vitest';
import { peopleOf, freshName, llmOf, removeModel, rename, usedBy, MODEL_WORDS } from '../src/models.ts';

const draft = () => ({ llm: { dialogue: 'a', extract: 'b', fallback: 'a', jobs: { diary: 'a', judge: 'b' }, providers: { a: { model: 'q' }, b: { model: 'g' } } } });
const w = { ...MODEL_WORDS.ja, remove: '' };

describe('the model tab', () => {
  it('renaming a model moves every job that used it', () => {
    const l = llmOf(draft());
    expect(rename(l, 'a', 'talky')).toBe(true);
    expect(Object.keys(l.providers)).toEqual(['talky', 'b']);
    expect([l.dialogue, l.fallback, l.jobs.diary, l.jobs.judge]).toEqual(['talky', 'talky', 'talky', 'b']);
    expect(rename(l, 'b', 'talky')).toBe(false);
    expect(rename(l, 'b', 'no spaces')).toBe(false);
  });
  it('removing a model sends its jobs back to their group', () => {
    const l = llmOf(draft());
    removeModel(l, 'b');
    expect([l.extract, l.jobs.judge, l.jobs.diary]).toEqual(['', undefined, 'a']);
  });
  it('says what each model does', () => {
    const l = llmOf(draft());
    expect(usedBy(l, 'a', w)).toEqual(['会話', '日記', '予備（落ちたとき）']);
    expect(usedBy(l, 'b', w)).toEqual(['話すかの判断', '裏の仕事']);
    expect(freshName(l.providers)).toBe('model1');
  });
  it('makes the section when there is none', () => {
    const d: Record<string, never> = {};
    expect(llmOf(d)).toEqual({ providers: {}, jobs: {}, people: {} });
  });
  it('people keep their model when it is renamed, and lose it when it is removed', () => {
    const l = llmOf({ llm: { dialogue: 'a', providers: { a: {}, b: {} }, people: { owner: 'b', '12': 'a' } } });
    const known = peopleOf(['12\tMio', 'no tab']);
    expect(known).toEqual([{ id: '12', name: 'Mio' }]);
    expect(usedBy(l, 'a', w, known)).toEqual(['会話', 'Mio']);
    expect(usedBy(l, 'b', w, known)).toEqual(['あなた']);
    rename(l, 'b', 'c');
    removeModel(l, 'a');
    expect(l.people).toEqual({ owner: 'c' });
  });
});
