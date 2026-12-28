'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import type { User } from '@/storage/database/shared/schema';
import { normalizeRole, type UserRole } from '@/lib/roles';

interface AuthContextType {
	user: User | null;
	isLoading: boolean;
	isAuthenticated: boolean;
	isAdmin: boolean;
	/** 角色：admin / ops / member（未登录为 null） */
	role: UserRole | null;
	login: (phone: string, password: string) => Promise<void>;
	register: (data: {
		phone: string;
		name: string;
		password: string;
		email?: string;
		avatar?: string;
	}) => Promise<void>;
	logout: () => Promise<void>;
	refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
	const [user, setUser] = useState<User | null>(null);
	const [isLoading, setIsLoading] = useState(true);

	const isAuthenticated = !!user;
	const isAdmin = user?.isAdmin || false;
	// 角色：库里 role 优先，老数据缺失时由 isAdmin 兜底推导
	const role: UserRole | null = user
		? user.role
			? normalizeRole(user.role)
			: user.isAdmin
				? 'admin'
				: 'member'
		: null;

	// 获取当前用户信息
	// 会话身份由 httpOnly cookie（签名 token）承载，同源 fetch 自动携带，不再手工注入身份头
	const refreshUser = useCallback(async () => {
		try {
			const response = await fetch('/api/user/me', {
				credentials: 'include',
			});

			if (response.ok) {
				const data = await response.json();
				setUser(data.user);
			} else {
				// 401表示未登录，这是正常状态，不需要打印错误日志
				if (response.status !== 401) {
					const errorText = await response.text();
					console.error('用户API错误:', response.status, errorText);
				}
				setUser(null);
			}
		} catch (error) {
			console.error('Failed to fetch user:', error);
			// 数据库连接失败时，设置为未登录状态，不影响应用运行
			setUser(null);
		} finally {
			setIsLoading(false);
		}
	}, []);

	useEffect(() => {
		refreshUser();
	}, []);

	// 登录
	const login = async (phone: string, password: string) => {
		const response = await fetch('/api/auth/login', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
			},
			credentials: 'include',
			body: JSON.stringify({ phone, password }),
		});

		if (!response.ok) {
			const data = await response.json();
			throw new Error(data.error || '登录失败');
		}

		const data = await response.json();
		setUser(data.user);
		setIsLoading(false);
	};

	// 注册
	const register = async (data: {
		phone: string;
		name: string;
		password: string;
		email?: string;
		avatar?: string;
	}) => {
		const response = await fetch('/api/auth/register', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
			},
			credentials: 'include',
			body: JSON.stringify(data),
		});

		if (!response.ok) {
			const errorData = await response.json();
			throw new Error(errorData.error || '注册失败');
		}

		const result = await response.json();
		setUser(result.user);
		setIsLoading(false);
	};

	// 登出
	const logout = async () => {
		try {
			await fetch('/api/auth/logout', {
				method: 'POST',
				credentials: 'include',
			});
		} catch (error) {
			console.error('Logout error:', error);
		} finally {
			setUser(null);
		}
	};

	return (
		<AuthContext.Provider
			value={{
				user,
				isLoading,
				isAuthenticated,
				isAdmin,
				role,
				login,
				register,
				logout,
				refreshUser,
			}}
		>
			{children}
		</AuthContext.Provider>
	);
}

export function useAuth() {
	const context = useContext(AuthContext);
	if (context === undefined) {
		throw new Error('useAuth must be used within an AuthProvider');
	}
	return context;
}
