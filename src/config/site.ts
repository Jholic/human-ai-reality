import { BASE_PATH, REPOSITORY, SITE_ORIGIN } from '../../site.config';

const repoUrl = `https://github.com/${REPOSITORY.owner}/${REPOSITORY.name}`;

export const SITE = {
  origin: SITE_ORIGIN,
  basePath: BASE_PATH,
  baseUrl: `${SITE_ORIGIN}${BASE_PATH}/`,
  projectId: 'human-ai-reality',
  name: 'HUMAN × AI × REALITY',
  shortName: 'HAR',
  subtitle: { en: 'An Open Archive of Thought, Action and Outcomes', ko: '생각·행동·결과의 공개 아카이브' },
  slogan: { en: "Don't just think. Act. Observe. Share.", ko: '생각만으로 끝내지 않는다. 실행하고, 관측하고, 공유한다.' },
  description: {
    ko: '한 사람의 질문, AI와의 논쟁, 실제 행동과 결과, 실패를 출처와 함께 기록하는 공개 연구 아카이브. 사람에게는 인터랙티브 전시로, AI에게는 검증 가능한 구조화 데이터로 같은 지식을 제공합니다.',
    en: 'An open research archive recording one person’s questions, arguments with AI, actual actions, outcomes and failures with sources — an interactive exhibition for people and verifiable structured data for machines, from one source.',
  },
  contentVersion: '0.2.0',
  schemaVersion: '1.0.0',
  launchDate: '2026-12-01',
  defaultAuthor: 'project-editor',
  repository: {
    ...REPOSITORY,
    url: repoUrl,
    issuesUrl: `${repoUrl}/issues`,
    changelogUrl: `${repoUrl}/blob/main/CHANGELOG.md`,
    sourceUrl: (path: string) => `${repoUrl}/blob/main/${path}`,
  },
  licenses: {
    code: { id: 'MIT', name: 'MIT License', url: 'https://opensource.org/license/mit' },
    content: { id: 'CC-BY-4.0', name: 'Creative Commons Attribution 4.0 International', url: 'https://creativecommons.org/licenses/by/4.0/' },
  },
  crawlerPolicy: {
    decidedAt: '2026-12-01',
    search: 'allowed',
    training: 'allowed',
    note: {
      ko: '소유자 결정(2026-12-01): 검색과 AI 학습 크롤러를 모두 허용. GitHub 프로젝트 사이트의 하위 경로 robots.txt는 효력이 없으므로 별도 차단 규칙은 두지 않았습니다. 색인·인용·학습 포함은 보장되지 않습니다.',
      en: 'Owner decision (2026-12-01): search and AI-training crawlers are both allowed. A robots.txt under a GitHub project-site path has no effect, so no blocking rules exist. Indexing, citation or inclusion in training is not guaranteed.',
    },
  },
} as const;

export type Lang = 'ko' | 'en';
