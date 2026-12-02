import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { normalizeEmail, normalizeWord } from '../../common/text/normalize.js';
import { hashPassword } from '../../modules/auth/password.service.js';
import type { SenseInput } from '../../modules/vocabulary/vocabulary-input.js';
import { insertEntryAggregate } from '../../modules/vocabulary/vocabulary-persistence.js';
import {
  CefrLevel,
  PartOfSpeech,
  RecordStatus,
  Role,
} from '../entities/enums.js';
import { User } from '../entities/user.entity.js';
import {
  VocabularyCategory,
  VocabularyEntry,
} from '../entities/vocabulary.entities.js';

/** Safe, obviously fake credential for the optional sample administrator (dev/test only). */
export const DEV_SAMPLE_ADMIN = {
  email: 'dev.admin@example.test',
  fullName: 'Dev Content Admin',
  password: 'Dev-Sample-Admin-2026!',
} as const;

const LEARNERS = [
  ['Nguyễn Văn An', 'an.nguyen@example.test'],
  ['Trần Thị Bình', 'binh.tran@example.test'],
  ['Lê Minh Châu', 'chau.le@example.test'],
  ['Phạm Quốc Dũng', 'dung.pham@example.test'],
  ['Hoàng Thu Hà', 'ha.hoang@example.test'],
] as const;

type SampleSense = Omit<SenseInput, 'categoryIds' | 'id'> & {
  categories: string[];
};
const sense = (
  partOfSpeech: PartOfSpeech,
  ipaUS: string,
  ipaUK: string | null,
  meaningVi: string,
  cefrLevel: CefrLevel | null,
  categories: string[],
  examples: Array<[string, string]>,
): SampleSense => ({
  partOfSpeech,
  ipaUS,
  ipaUK,
  meaningVi,
  cefrLevel,
  usageNote: null,
  categories,
  examples: examples.map(([exampleEn, exampleVi]) => ({
    exampleEn,
    exampleVi,
  })),
});

const SAMPLE_ENTRIES: Array<{ word: string; senses: SampleSense[] }> = [
  {
    word: 'apple',
    senses: [
      sense(
        PartOfSpeech.NOUN,
        '/ˈæp.əl/',
        '/ˈæp.əl/',
        'quả táo',
        CefrLevel.A1,
        ['food-drink'],
        [
          ['I eat an apple every morning.', 'Tôi ăn một quả táo mỗi sáng.'],
          ['This apple is sweet.', 'Quả táo này rất ngọt.'],
        ],
      ),
    ],
  },
  {
    word: 'book',
    senses: [
      sense(
        PartOfSpeech.NOUN,
        '/bʊk/',
        '/bʊk/',
        'quyển sách',
        CefrLevel.A1,
        ['education'],
        [
          ['I read a book every day.', 'Tôi đọc một quyển sách mỗi ngày.'],
          ['This book is interesting.', 'Quyển sách này rất thú vị.'],
        ],
      ),
      sense(
        PartOfSpeech.VERB,
        '/bʊk/',
        '/bʊk/',
        'đặt chỗ, đặt trước',
        CefrLevel.A2,
        ['travel-transportation'],
        [['I booked a hotel yesterday.', 'Tôi đã đặt khách sạn hôm qua.']],
      ),
    ],
  },
  {
    word: 'record',
    senses: [
      sense(
        PartOfSpeech.NOUN,
        '/ˈrek.ərd/',
        '/ˈrek.ɔːd/',
        'hồ sơ, bản ghi',
        CefrLevel.B1,
        ['work-business'],
        [
          [
            'Keep a record of your expenses.',
            'Hãy ghi lại các khoản chi tiêu của bạn.',
          ],
        ],
      ),
      sense(
        PartOfSpeech.VERB,
        '/rɪˈkɔːrd/',
        '/rɪˈkɔːd/',
        'ghi âm, ghi lại',
        CefrLevel.B1,
        ['technology'],
        [['Please record the meeting.', 'Vui lòng ghi âm cuộc họp.']],
      ),
    ],
  },
  {
    word: 'travel',
    senses: [
      sense(
        PartOfSpeech.VERB,
        '/ˈtræv.əl/',
        '/ˈtræv.əl/',
        'đi du lịch, di chuyển',
        CefrLevel.A2,
        ['travel-transportation'],
        [
          [
            'We travel to Da Nang every summer.',
            'Chúng tôi đi Đà Nẵng mỗi mùa hè.',
          ],
        ],
      ),
      sense(
        PartOfSpeech.NOUN,
        '/ˈtræv.əl/',
        '/ˈtræv.əl/',
        'việc đi lại',
        CefrLevel.B1,
        ['travel-transportation'],
        [
          [
            'Air travel is getting cheaper.',
            'Đi lại bằng máy bay ngày càng rẻ.',
          ],
        ],
      ),
    ],
  },
  {
    word: 'beautiful',
    senses: [
      sense(
        PartOfSpeech.ADJECTIVE,
        '/ˈbjuː.t̬ə.fəl/',
        '/ˈbjuː.tɪ.fəl/',
        'đẹp',
        CefrLevel.A1,
        ['daily-life'],
        [['She has a beautiful smile.', 'Cô ấy có nụ cười đẹp.']],
      ),
    ],
  },
  {
    word: 'appointment',
    senses: [
      sense(
        PartOfSpeech.NOUN,
        '/əˈpɔɪnt.mənt/',
        '/əˈpɔɪnt.mənt/',
        'cuộc hẹn',
        CefrLevel.B1,
        ['work-business', 'health-body'],
        [
          [
            'I have a doctor’s appointment at nine.',
            'Tôi có cuộc hẹn với bác sĩ lúc chín giờ.',
          ],
        ],
      ),
    ],
  },
  {
    word: 'negotiate',
    senses: [
      sense(
        PartOfSpeech.VERB,
        '/nɪˈɡoʊ.ʃi.eɪt/',
        '/nɪˈɡəʊ.ʃi.eɪt/',
        'đàm phán, thương lượng',
        CefrLevel.B2,
        ['work-business'],
        [
          [
            'They negotiated a better price.',
            'Họ đã thương lượng được giá tốt hơn.',
          ],
        ],
      ),
    ],
  },
  {
    word: 'make a decision',
    senses: [
      sense(
        PartOfSpeech.VERB,
        '/meɪk ə dɪˈsɪʒ.ən/',
        '/meɪk ə dɪˈsɪʒ.ən/',
        'đưa ra quyết định',
        null,
        ['daily-life'],
        [['It is time to make a decision.', 'Đã đến lúc đưa ra quyết định.']],
      ),
    ],
  },
];

/** Optional sample data for local development. Never runs in production (see seed.ts). */
export async function seedDevFixtures(
  source: DataSource,
  log: (message: string) => void = () => undefined,
): Promise<void> {
  let users = 0;
  const insertUser = async (
    fullName: string,
    email: string,
    role: Role,
    passwordHash: string | null,
  ) => {
    const normalized = normalizeEmail(email);
    const result = await source
      .createQueryBuilder()
      .insert()
      .into(User)
      .values({
        id: randomUUID(),
        fullName,
        email: normalized,
        normalizedEmail: normalized,
        passwordHash,
        role,
        status: RecordStatus.ACTIVE,
        mustChangePassword: false,
        authVersion: 0,
      })
      .orIgnore()
      .returning('id')
      .execute();
    if ((result.raw as unknown[]).length > 0) users += 1;
  };
  for (const [fullName, email] of LEARNERS)
    await insertUser(fullName, email, Role.LEARNER, null);
  await insertUser(
    DEV_SAMPLE_ADMIN.fullName,
    DEV_SAMPLE_ADMIN.email,
    Role.ADMIN,
    await hashPassword(DEV_SAMPLE_ADMIN.password),
  );

  const categories = await source.getRepository(VocabularyCategory).find();
  const categoryBySlug = new Map(
    categories.map((category) => [category.slug, category.id]),
  );
  let entries = 0;
  for (const sample of SAMPLE_ENTRIES) {
    if (
      await source
        .getRepository(VocabularyEntry)
        .existsBy({ normalizedWord: normalizeWord(sample.word) })
    )
      continue;
    await source.transaction((manager) =>
      insertEntryAggregate(
        manager,
        {
          word: sample.word,
          status: RecordStatus.ACTIVE,
          senses: sample.senses.map(({ categories: slugs, ...rest }) => ({
            ...rest,
            categoryIds: slugs.flatMap((slug) => {
              const id = categoryBySlug.get(slug);
              return id ? [id] : [];
            }),
          })),
        },
        null,
      ),
    );
    entries += 1;
  }
  log(
    `Dev fixtures: ${users} users and ${entries} vocabulary entries created (existing rows untouched).`,
  );
}
