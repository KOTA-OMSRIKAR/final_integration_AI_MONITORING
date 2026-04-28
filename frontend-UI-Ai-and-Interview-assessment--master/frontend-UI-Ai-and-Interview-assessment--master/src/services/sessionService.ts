import { sessionClient } from './apiClient';
import type { SessionResponse, SubmitAnswerRequest, Question, SessionStatus } from '../types/session';

export const sessionService = {
    /**
     * Initializes a new session.
     */
    async startSession(candidateId: string, domainId: string = "web-dev"): Promise<SessionResponse> {
        console.log(`[sessionService] startSession candidateId: ${candidateId}, domain: ${domainId}`);
        const { data } = await sessionClient.post<SessionResponse>(`/assessment/start?user_id=1&domain=${domainId}`);
        return {
            sessionId: data?.session_id?.toString() || "0",
            currentQuestionIndex: 0,
            status: "started"
        };
    },

    /**
     * Fetches current question in the session.
     */
    async getQuestion(sessionId: string): Promise<Question> {
        const { data } = await sessionClient.get<any>(`/assessment/${sessionId}/question`);
        return {
            questionId: data?.index?.toString() || "0",
            text: data?.text || "No question text available",
            difficulty: data?.difficulty || "medium",
            type: "technical"
        };
    },

    /**
     * Submits an answer to current question.
     */
    async submitAnswer(sessionId: string, request: SubmitAnswerRequest): Promise<any> {
        console.log(`[sessionService] submitAnswer sessionId: ${sessionId}, request:`, request);
        const { data } = await sessionClient.post<any>(`/assessment/${sessionId}/submit?answer_text=${encodeURIComponent(request.answerText)}`);
        return {
            status: data?.status?.toLowerCase() || "ongoing",
            currentQuestionIndex: (data?.next_index !== undefined ? data.next_index - 1 : 0)
        };
    },

    /**
     * Views session state/status overall.
     */
    async getStatus(sessionId: string): Promise<SessionStatus> {
        const { data } = await sessionClient.get<SessionStatus>(`/assessment/${sessionId}/status`);
        return data;
    },

    /**
     * Gets session final or summary results.
     */
    async getResults(sessionId: string) {
        const { data } = await sessionClient.get(`/assessment/${sessionId}/results`);
        return data;
    },

    /**
     * Terminates a session forcefully.
     */
    async terminateSession(sessionId: string, reason = "User requested") {
        const { data } = await sessionClient.post(`/session/${sessionId}/end`, null, {
            params: { status: "TERMINATED", reason }
        });
        return data;
    }
};
