'use client';
import { useEffect, useRef, useState } from 'react';
import type { Line } from './types';

type Agent = { start(): Promise<void>; stop(): Promise<void>; waitForDisconnect(): Promise<void>; getInteractionId(): string | undefined };
export type Talk = 'ready' | 'connecting' | 'on' | 'over';

/** A call with the agent in this browser. Sarvam's SDK does the sound; our server hands it the line. */
export function useTalk(onOver: (callId: string) => void) {
  const [state, setState] = useState<Talk>('ready');
  const [lines, setLines] = useState<Line[]>([]);
  const [speaking, setSpeaking] = useState<'ai' | null>(null);
  const [problem, setProblem] = useState<string>();
  const agent = useRef<Agent | null>(null);
  const id = useRef<string | null>(null);
  const over = useRef(onOver);
  over.current = onOver;

  const finish = () => {
    const was = id.current;
    id.current = null;
    const a = agent.current;
    agent.current = null;
    void a?.stop().catch(() => {});
    if (was) over.current(was);
  };
  useEffect(() => {
    // Closing the page ends the call, so what she said is still saved.
    window.addEventListener('pagehide', finish);
    return () => {
      window.removeEventListener('pagehide', finish);
      finish();
    };
  }, []);

  /** Must run from a tap, or the browser refuses the microphone and the sound. */
  const start = async (open: () => Promise<{ call: string; setup: object }>) => {
    setProblem(undefined);
    setState('connecting');
    try {
      // Ask for the microphone first. If that is refused, no call is used up.
      (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
      const { ConversationAgent, BrowserAudioInterface, InteractionType, AgentState } = await import('@sarvam/voice-agents-sdk/browser');
      const { call, setup } = await open();
      id.current = call;
      const a = new ConversationAgent({
        apiKey: '',
        baseUrl: `${location.origin}/api/talk/${call}/`,
        config: { ...(setup as any), interaction_type: InteractionType.CALL },
        audioInterface: new BrowserAudioInterface(),
        transcriptCallback: async (m) => {
          const text = m.content.trim();
          if (text) setLines((l) => [...l, { who: String(m.role) === 'user' ? 'mom' : 'ai', text }]);
        },
        stateCallback: (s) => setSpeaking(s === AgentState.SPEAKING ? 'ai' : null),
        endCallback: async () => {
          if (id.current !== call) return;
          setState('over');
          finish();
        },
      }) as Agent;
      agent.current = a;
      await a.start();
      // The SDK's own waitForConnect says yes while it is still connecting, and a lost line never reaches endCallback.
      // So wait for the id the server gives out when it has picked up, and watch for the line closing.
      let closed = false;
      void a.waitForDisconnect().then(() => {
        closed = true;
        if (id.current !== call || !a.getInteractionId()) return;
        setState('over');
        finish();
      });
      for (const end = Date.now() + 15_000; !a.getInteractionId(); await new Promise((ok) => setTimeout(ok, 100))) {
        if (id.current !== call) return;
        if (closed || Date.now() > end) throw new Error('No line');
      }
      if (id.current === call) setState('on');
    } catch (e) {
      const name = (e as Error).name;
      if (id.current) finish();
      setProblem(name === 'NotAllowedError' ? 'mic' : name === 'NotFoundError' ? 'no-mic' : 'line');
      setState('ready');
    }
  };
  const stop = () => {
    setState('over');
    finish();
  };
  return { state, lines, speaking, problem, start, stop };
}
