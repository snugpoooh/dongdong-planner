import { useMemo, useState } from 'react';
import { ArrowLeft, Briefcase, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { Card, Modal, ModalHead, PageHead, Seg } from '../components/ui';
import { TaskRow, TrackBadge, useTrackName } from '../components/tasks';
import { useStore } from '../store/store';
import { openTask, useUi } from '../store/ui';
import { byOrder, progressOf } from '../store/selectors';
import { diffDays, mdDow } from '../lib/date';
import { useToday } from '../lib/hooks';
import { go } from '../lib/router';
import { uid } from '../lib/id';
import type { Project, Task } from '../store/types';

export function ProjectsPage() {
  const projectsAll = useStore((s) => s.projects);
  const tasksAll = useStore((s) => s.tasks);
  const tracks = useStore((s) => s.settings.tracks);
  const [editing, setEditing] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const categories = useStore((s) => s.settings.projectCategories ?? []);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const projects = useMemo(
    () => projectsAll.filter((p) => !p.deletedAt && (filter === 'all' || p.track === filter)).sort((a, b) => a.order - b.order),
    [projectsAll, filter],
  );
  // 카테고리 순서대로 묶고, 카테고리가 없거나 지워진 프로젝트는 맨 아래 「미분류」에 둔다.
  const sections = useMemo(() => {
    if (categories.length === 0) return null;
    const known = new Set(categories.map((c) => c.id));
    const list = categories.map((c) => ({ id: c.id, name: c.name, items: projects.filter((p) => p.category === c.id) }));
    const rest = projects.filter((p) => !p.category || !known.has(p.category));
    if (rest.length) list.push({ id: '', name: '미분류', items: rest });
    return list;
  }, [categories, projects]);
  const toggle = (id: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const card = (p: Project) => (
    <ProjectCard key={p.id} project={p} tasks={tasksAll.filter((t) => !t.deletedAt && t.projectId === p.id).sort(byOrder)} onEdit={() => setEditing(p.id)} />
  );
  return (
    <div className="page">
      <PageHead
        eyebrow="Projects"
        title="프로젝트"
        desc="마감일과 선행 업무를 연결하고, 같은 체크 상태를 모든 계획 화면에서 확인합니다."
        side={
          <button className="btn btn-primary btn-lg" onClick={() => setEditing('__new')}>
            <Plus /> 프로젝트 추가
          </button>
        }
      />
      {tracks.length > 1 && projectsAll.some((p) => !p.deletedAt) && (
        <div style={{ marginBottom: 14 }}>
          <Seg value={filter} onChange={setFilter} options={[{ value: 'all', label: '전체' }, ...tracks.map((t) => ({ value: t.id, label: t.name }))]} />
        </div>
      )}
      <div className={sections ? 'proj-cats' : 'stack'}>
        {projects.length === 0 && (
          <Card>
            <div className="empty">여러 개의 할 일을 마쳐야 완성되는 일을 프로젝트로 묶어보세요.</div>
          </Card>
        )}
        {sections === null
          ? projects.map(card)
          : projects.length > 0 &&
            sections
              .filter((sec) => filter === 'all' || sec.items.length > 0)
              .map((sec) => {
              const open = !collapsed.has(sec.id);
              const tasksOf = (id: string) => tasksAll.filter((t) => !t.deletedAt && t.projectId === id);
              const prog = progressOf(sec.items.flatMap((p) => tasksOf(p.id)));
              const bodyId = `proj-cat-${sec.id || 'none'}`;
              return (
                <section key={sec.id || 'none'} className={`proj-cat${open ? '' : ' closed'}${sec.id ? '' : ' uncategorized'}`}>
                  <header className="proj-cat-side">
                    <button className="proj-cat-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => toggle(sec.id)}>
                      <ChevronDown className="proj-cat-chev" aria-hidden />
                      <h2 className="proj-cat-name">{sec.name}</h2>
                    </button>
                    <div className="proj-cat-meta">
                      <span>프로젝트 {sec.items.length}개</span>
                      {prog.total > 0 && <span>업무 {prog.done}/{prog.total} · {prog.pct}%</span>}
                    </div>
                    {prog.total > 0 && (
                      <div className="proj-cat-bar" aria-hidden>
                        <div style={{ width: `${prog.pct}%` }} />
                      </div>
                    )}
                    {sec.id && (
                      <button className="proj-cat-add" onClick={() => setEditing(`__new:${sec.id}`)}>
                        <Plus aria-hidden /> 프로젝트 추가
                      </button>
                    )}
                  </header>
                  <div className="proj-cat-body" id={bodyId}>
                    {sec.items.length === 0 ? (
                      <div className="proj-cat-empty">아직 프로젝트가 없습니다.</div>
                    ) : open ? (
                      <div className="stack">{sec.items.map(card)}</div>
                    ) : (
                      <ul className="proj-cat-mini">
                        {sec.items.map((p) => (
                          <li key={p.id}>
                            <button onClick={() => go(`projects/${p.id}`)}>
                              <span className="proj-cat-mini-title">{p.title}</span>
                              <Deadline p={p} />
                              <span className="proj-cat-mini-pct">{progressOf(tasksOf(p.id)).pct}%</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              );
            })}
      </div>
      {editing && (
        <ProjectModal
          id={editing.startsWith('__new') ? undefined : editing}
          defaultCategory={editing.startsWith('__new:') ? editing.slice(6) : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function Deadline({ p }: { p: Project }) {
  const today = useToday();
  if (!p.deadline) return <span className="small" style={{ color: 'var(--ink-2)' }}>마감일 미지정</span>;
  const d = diffDays(today, p.deadline);
  return (
    <span className="small" style={{ color: d < 0 ? 'var(--danger)' : 'var(--ink-2)' }}>
      마감 {mdDow(p.deadline)} · {d === 0 ? 'D-day' : d > 0 ? `D-${d}` : `${-d}일 지남`}
    </span>
  );
}

function SubtaskInput({ projectId, track }: { projectId: string; track: string | null }) {
  const addTasksFromText = useStore((s) => s.addTasksFromText);
  const [text, setText] = useState('');
  const submit = () => {
    if (!text.trim()) return;
    addTasksFromText(text, { projectId, track, date: null });
    setText('');
  };
  return (
    <div className="quick-add" style={{ marginBottom: 12 }}>
      <textarea
        className="textarea"
        rows={1}
        placeholder="하위 업무를 적고 Enter로 추가..."
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData('text');
          if (pasted.includes('\n')) {
            e.preventDefault();
            addTasksFromText(text + pasted, { projectId, track, date: null });
            setText('');
          }
        }}
      />
      <button className="btn btn-primary" onClick={submit}>
        <Plus /> 추가
      </button>
    </div>
  );
}

function ProjectCard({ project: p, tasks, onEdit }: { project: Project; tasks: Task[]; onEdit: () => void }) {
  const prog = progressOf(tasks);
  return (
    <Card
      icon={<Briefcase />}
      title={
        <span className="row" style={{ gap: 8 }}>
          {p.title} <TrackBadge id={p.track} />
        </span>
      }
      actions={
        <>
          <button className="btn btn-ghost btn-sm" onClick={() => go(`projects/${p.id}`)}>
            열기
          </button>
          <button className="btn btn-outline btn-sm" onClick={onEdit}>
            편집
          </button>
        </>
      }
    >
      <SubtaskInput projectId={p.id} track={p.track} />
      <div className="row" style={{ marginBottom: 8 }}>
        <Deadline p={p} />
        <span className="spacer" />
        <span style={{ fontWeight: 800, fontSize: 'calc(15px * var(--font-scale))' }}>{prog.pct}%</span>
      </div>
      <div className="progress">
        <div style={{ width: `${prog.pct}%` }} />
      </div>
      <div className="tiny" style={{ color: 'var(--ink-2)', margin: '10px 0 2px' }}>
        {prog.done} / {prog.total} 완료
      </div>
      {tasks.length === 0 ? (
        <div className="empty">프로젝트를 실행할 업무를 추가하세요.</div>
      ) : (
        tasks.map((t) => <TaskRow key={t.id} task={t} withGroup compact extraSub={t.date ? undefined : '날짜 미정'} withDate={!!t.date} />)
      )}
    </Card>
  );
}

export function ProjectDetailPage({ id }: { id: string }) {
  const p = useStore((s) => s.projects.find((x) => x.id === id));
  const tasksAll = useStore((s) => s.tasks);
  const trackName = useTrackName();
  const categoryName = useStore((s) => (p?.category ? s.settings.projectCategories?.find((c) => c.id === p.category)?.name : undefined));
  const [editing, setEditing] = useState(false);
  const tasks = useMemo(() => tasksAll.filter((t) => !t.deletedAt && t.projectId === id).sort(byOrder), [tasksAll, id]);
  if (!p || p.deletedAt) {
    return (
      <div className="page">
        <button className="btn btn-ghost" onClick={() => go('projects')}>
          <ArrowLeft /> 프로젝트 목록
        </button>
        <div className="empty" style={{ marginTop: 20 }}>
          프로젝트를 찾을 수 없습니다.
        </div>
      </div>
    );
  }
  const prog = progressOf(tasks);
  const open = tasks.filter((t) => t.status === 'todo' || t.status === 'in_progress' || t.status === 'delegated');
  const closed = tasks.filter((t) => !open.includes(t));
  return (
    <div className="page narrow">
      <button className="btn btn-ghost" style={{ marginBottom: 12, marginLeft: -8 }} onClick={() => go('projects')}>
        <ArrowLeft /> 프로젝트 목록
      </button>
      <PageHead
        eyebrow={[categoryName, trackName(p.track)].filter(Boolean).join(' · ') || 'Project'}
        title={p.title}
        desc={<Deadline p={p} />}
        side={
          <div className="navgroup">
            <button className="btn btn-outline" onClick={() => setEditing(true)}>
              편집
            </button>
            <button className="btn btn-primary" onClick={() => openTask({ projectId: p.id, track: p.track, date: null })}>
              <Plus /> 업무 추가
            </button>
          </div>
        }
      />
      <div className="stack">
        <Card>
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="small" style={{ color: 'var(--ink-2)' }}>
              {prog.done} / {prog.total} 완료
            </span>
            <span className="spacer" />
            <span style={{ fontWeight: 800, fontSize: 'calc(20px * var(--font-scale))' }}>{prog.pct}%</span>
          </div>
          <div className="progress">
            <div style={{ width: `${prog.pct}%` }} />
          </div>
          {p.memo && (
            <div className="small" style={{ whiteSpace: 'pre-wrap', marginTop: 14, color: 'var(--ink-2)' }}>
              {p.memo}
            </div>
          )}
        </Card>
        <Card kicker="Next actions" title="해야 할 업무">
          <SubtaskInput projectId={p.id} track={p.track} />
          {open.length === 0 ? <div className="empty">남은 업무가 없습니다.</div> : open.map((t) => <TaskRow key={t.id} task={t} withGroup withDate={!!t.date} extraSub={t.date ? undefined : '날짜 미정'} />)}
        </Card>
        {closed.length > 0 && (
          <Card kicker="Done" title="마친 업무">
            {closed.map((t) => (
              <TaskRow key={t.id} task={t} withDate={!!t.date} compact />
            ))}
          </Card>
        )}
      </div>
      {editing && <ProjectModal id={p.id} onClose={() => setEditing(false)} />}
    </div>
  );
}

const NEW_CATEGORY = '__new_category';

function ProjectModal({ id, defaultCategory, onClose }: { id?: string; defaultCategory?: string; onClose: () => void }) {
  const existing = useStore((s) => (id ? s.projects.find((p) => p.id === id) : undefined));
  const tracks = useStore((s) => s.settings.tracks);
  const categories = useStore((s) => s.settings.projectCategories ?? []);
  const { addProject, updateProject, deleteProject, updateSettings } = useStore.getState();
  const notify = useUi((s) => s.notify);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [track, setTrack] = useState(existing?.track ?? tracks[0]?.id ?? '');
  const [category, setCategory] = useState(() => {
    const c = existing ? existing.category : defaultCategory;
    return c && categories.some((x) => x.id === c) ? c : '';
  });
  const [newCategory, setNewCategory] = useState('');
  const [deadline, setDeadline] = useState(existing?.deadline ?? '');
  const [memo, setMemo] = useState(existing?.memo ?? '');
  const save = () => {
    if (!title.trim()) return notify('프로젝트 이름을 입력하세요.');
    let categoryId: string | null = category || null;
    if (category === NEW_CATEGORY) {
      const name = newCategory.trim();
      if (!name) return notify('새 카테고리 이름을 입력하세요.');
      const same = categories.find((c) => c.name === name);
      if (same) categoryId = same.id;
      else {
        categoryId = uid();
        updateSettings({ projectCategories: [...categories, { id: categoryId, name }] });
      }
    }
    const data = { title: title.trim(), track: track || null, category: categoryId, deadline: deadline || null, memo };
    if (existing) updateProject(existing.id, data);
    else addProject(data);
    onClose();
  };
  return (
    <Modal onClose={onClose} size="md" label="프로젝트">
      <ModalHead kicker="Project" title={existing ? '프로젝트 편집' : '새 프로젝트'} onClose={onClose} />
      <div className="modal-body" style={{ paddingTop: 8 }}>
        <label className="field-label">이름</label>
        <input className="input" data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && save()} />
        <label className="field-label" style={{ marginTop: 12 }}>
          카테고리
        </label>
        <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">미분류</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value={NEW_CATEGORY}>+ 새 카테고리 만들기</option>
        </select>
        {category === NEW_CATEGORY && (
          <input
            className="input"
            style={{ marginTop: 8 }}
            autoFocus
            placeholder="새 카테고리 이름 (예: 회사, 집, 공부)"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && save()}
          />
        )}
        <div className="two-col" style={{ marginTop: 12, gap: 12 }}>
          <div>
            <label className="field-label">트랙</label>
            <select className="select" value={track} onChange={(e) => setTrack(e.target.value)}>
              <option value="">지정 안 함</option>
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">마감일</label>
            <input className="input" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
        </div>
        <label className="field-label" style={{ marginTop: 12 }}>
          메모
        </label>
        <textarea className="textarea" rows={3} value={memo} placeholder="목적, 완료 기준, 참고할 내용" onChange={(e) => setMemo(e.target.value)} />
      </div>
      <div className="modal-foot">
        {existing && (
          <button
            className="btn btn-danger btn-sm"
            onClick={() => {
              deleteProject(existing.id);
              notify('프로젝트를 휴지통으로 옮겼습니다.');
              onClose();
              go('projects');
            }}
          >
            <Trash2 /> 삭제
          </button>
        )}
        <span className="spacer" />
        <button className="btn btn-ghost" onClick={onClose}>
          취소
        </button>
        <button className="btn btn-primary" onClick={save}>
          저장
        </button>
      </div>
    </Modal>
  );
}
