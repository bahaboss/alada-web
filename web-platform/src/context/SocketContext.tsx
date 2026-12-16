import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  SocketEvents,
  type ClientToServerEvents,
  type Region,
  type ServerToClientEvents,
} from '@alada/shared';
import { SOCKET_BASE_URL } from '../lib/api-client';
import { useAuth } from './AuthContext';

export type AladaClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface SocketContextValue {
  socket: AladaClientSocket | null;
  connected: boolean;
  lastError: string | null;
  joinRegion: (region: Region) => Promise<boolean>;
  leaveRegion: (region: Region) => Promise<void>;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [socket, setSocket] = useState<AladaClientSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setSocket(null);
      setConnected(false);
      setLastError(null);
      return;
    }

    const client: AladaClientSocket = io(SOCKET_BASE_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
      reconnectionDelay: 1200,
    });

    setSocket(client);

    const handleConnect = () => {
      setConnected(true);
      setLastError(null);
    };
    const handleDisconnect = () => {
      setConnected(false);
    };
    const handleConnectError = (err: Error) => {
      setConnected(false);
      setLastError(err.message || 'Hakyky wagt birikmesinde säwlik');
    };

    client.on('connect', handleConnect);
    client.on('disconnect', handleDisconnect);
    client.on('connect_error', handleConnectError);

    return () => {
      client.off('connect', handleConnect);
      client.off('disconnect', handleDisconnect);
      client.off('connect_error', handleConnectError);
      client.disconnect();
    };
  }, [token]);

  const joinRegion = useCallback(
    (region: Region): Promise<boolean> =>
      new Promise((resolve) => {
        if (!socket || !socket.connected) {
          resolve(false);
          return;
        }
        socket.emit(SocketEvents.ROOM_JOIN_REGION, { region }, (result) => {
          resolve(result.ok);
        });
      }),
    [socket],
  );

  const leaveRegion = useCallback(
    (region: Region): Promise<void> =>
      new Promise((resolve) => {
        if (!socket || !socket.connected) {
          resolve();
          return;
        }
        socket.emit(SocketEvents.ROOM_LEAVE_REGION, { region }, () => {
          resolve();
        });
      }),
    [socket],
  );

  const value = useMemo<SocketContextValue>(
    () => ({
      socket,
      connected,
      lastError,
      joinRegion,
      leaveRegion,
    }),
    [socket, connected, lastError, joinRegion, leaveRegion],
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return ctx;
}

/**
 * Subscribe to a typed ServerToClientEvents channel with stable handler ref
 * (`advanced-event-handler-refs` pattern — avoids tearing down listeners on re-render).
 */
export function useSocketEvent<K extends keyof ServerToClientEvents>(
  event: K,
  handler: ServerToClientEvents[K],
): void {
  const { socket } = useSocket();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!socket) return;
    const listener = ((...args: Parameters<ServerToClientEvents[K]>) => {
      (handlerRef.current as (...a: Parameters<ServerToClientEvents[K]>) => void)(...args);
    }) as ServerToClientEvents[K];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    socket.on(event, listener as any);
    return () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      socket.off(event, listener as any);
    };
  }, [socket, event]);
}
