import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import {
  type AuthResponseDTO,
  type OrganizationDTO,
  type UserDTO
} from "@prospectflow/shared";
import { api, clearSession, getStoredSession, storeSession } from "./api.js";

interface AuthState {
  user: UserDTO | null;
  organization: OrganizationDTO | null;
  loading: boolean;
}

interface AuthContextValue extends AuthState {
  login(email: string, password: string): Promise<void>;
  register(input: {
    name: string;
    email: string;
    password: string;
    organizationName: string;
  }): Promise<void>;
  logout(): Promise<void>;
  refreshProfile(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    organization: null,
    loading: true
  });

  const applyAuthResponse = useCallback((data: AuthResponseDTO) => {
    storeSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    setState({ user: data.user, organization: data.organization, loading: false });
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!getStoredSession()) {
      setState({ user: null, organization: null, loading: false });
      return;
    }
    try {
      const { data } = await api.get<{ user: UserDTO; organization: OrganizationDTO }>(
        "/auth/me"
      );
      setState({ user: data.user, organization: data.organization, loading: false });
    } catch {
      setState({ user: null, organization: null, loading: false });
    }
  }, []);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const onForcedLogout = () => {
      clearSession();
      setState({ user: null, organization: null, loading: false });
    };
    window.addEventListener("prospectflow:logout", onForcedLogout);
    return () => window.removeEventListener("prospectflow:logout", onForcedLogout);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<AuthResponseDTO>("/auth/login", {
        email,
        password
      });
      applyAuthResponse(data);
    },
    [applyAuthResponse]
  );

  const register = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      organizationName: string;
    }) => {
      const { data } = await api.post<AuthResponseDTO>("/auth/register", input);
      applyAuthResponse(data);
    },
    [applyAuthResponse]
  );

  const logout = useCallback(async () => {
    const session = getStoredSession();
    if (session?.refreshToken) {
      try {
        await api.post("/auth/logout", { refreshToken: session.refreshToken });
      } catch {
        // Logout must always succeed locally.
      }
    }
    clearSession();
    setState({ user: null, organization: null, loading: false });
  }, []);

  const value = useMemo(
    () => ({ ...state, login, register, logout, refreshProfile }),
    [state, login, register, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
