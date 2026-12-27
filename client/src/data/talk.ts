// What people say to each other about a piece of work: comments, feedback on a design, replies to both, and reactions.
import type { Comment, Feedback, Health, Like, ReactionId, Round, Who } from '../../../shared/model.ts';
import { drop, get, patch, put, useBasil } from './store.ts';
import { now } from './time.ts';
import { indexed, newId } from './work.ts';

/** One thing someone said, with what others answered. */
export interface Post {
  id: string;
  who: Who;
  text: string;
  at: string;
  /** Where it was said, if not in Basil. */
  src?: string;
  /** Set when it asks for a change to the design. */
  feedback?: Feedback;
  comment?: Comment;
  replies: Post[];
}
/** A revision with everything said about it. Without a round, it is what was said before the first one. */
export interface Chapter {
  round?: Round;
  posts: Post[];
}

const fromFeedback = (f: Feedback): Post => ({
  id: f.id,
  who: f.who,
  text: f.text,
  at: f.at,
  ...(f.src !== 'review' && { src: f.src }),
  feedback: f,
  replies: [],
});
const fromComment = (c: Comment): Post => ({ id: c.id, who: c.who, text: c.text, at: c.at, comment: c, replies: [] });
const byTime = (a: Post, b: Post) => (a.at < b.at ? -1 : 1);

/** Puts every answer under what it answers. An answer to an answer joins the same thread. */
export function postsOf(feedback: Feedback[], comments: Comment[]): Post[] {
  const posts = new Map([...feedback.map(fromFeedback), ...comments.map(fromComment)].map((p) => [p.id, p]));
  const answers = (p: Post) => posts.get((p.feedback ?? p.comment)?.re ?? '');
  const roots: Post[] = [];
  for (const post of posts.values()) {
    let root = answers(post);
    // Two that answer each other can't happen, but must not hang the page either.
    for (let i = 0; root && answers(root) && i < 20; i++) root = answers(root);
    (root && root !== post ? root.replies : roots).push(post);
  }
  for (const r of roots) r.replies.sort(byTime);
  return roots.sort(byTime);
}

/** A ticket's whole conversation, one chapter for each revision. */
export function chaptersOf(rounds: Round[], feedback: Feedback[], comments: Comment[]): Chapter[] {
  const chapters: Chapter[] = [{ posts: [] }, ...rounds.map((round) => ({ round, posts: [] as Post[] }))];
  for (const post of postsOf(feedback, comments)) {
    const about = post.feedback?.r ?? post.comment?.r;
    const home = chapters.find((c) => c.round && c.round.id === about) ?? chapters.findLast((c) => !c.round || c.round.at <= post.at)!;
    home.posts.push(post);
  }
  return chapters.filter((c) => c.round || c.posts.length);
}
export const saidIn = (posts: Post[]) => posts.reduce((n, p) => n + 1 + p.replies.length, 0);

export const addComment = (on: string, text: string, more: { health?: Health; re?: string; r?: string } = {}) =>
  put('comments', { ...more, id: newId('c'), t: on, who: get().me, text, at: now() });
/** Takes back something said, and returns a way to say it again. */
export function unsay({ feedback, comment }: Post) {
  if (feedback) drop('feedback', feedback.id);
  if (comment) drop('comments', comment.id);
  return () => {
    if (feedback) put('feedback', feedback);
    if (comment) put('comments', comment);
  };
}
export const decide = (f: Feedback, change: Pick<Partial<Feedback>, 'ok' | 'did'>) => patch('feedback', f.id, change);

/* Reactions */
const likeIndex = indexed((all: Like[]) => Map.groupBy(all, (l) => l.on));
const NONE: Like[] = [];
export const useLikes = (on: string): Like[] => useBasil((s) => likeIndex(s.likes).get(on) ?? NONE);
/** Adds your reaction, or takes it back. `people` keeps it inside a private conversation. */
export function react(on: string, e: ReactionId, people?: Who[]) {
  const { me, likes } = get();
  const id = `${on}.${me}.${e}`.slice(-120);
  if (likes.some((l) => l.id === id)) drop('likes', id);
  else put('likes', { id, on, who: me, e, ...(people && { people }) });
}
