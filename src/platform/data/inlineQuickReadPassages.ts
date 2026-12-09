import type { ReligionId } from '../types/religion';

export interface QuickReadVerse {
  num: string;
  original?: string;
  translation: string;
}

export interface QuickReadPassage {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  sourceAttribution: string;
  direction?: 'rtl' | 'ltr';
  verses: QuickReadVerse[];
}

export const INLINE_QUICK_READ_PASSAGES: Record<ReligionId, QuickReadPassage[]> = {
  islam: [
    {
      id: 'isl-fatihah',
      label: '1. Al-Fatihah',
      title: 'Surah 1 · Al-Fatihah (The Opening)',
      subtitle: 'Meccan · Verses 1–4',
      sourceAttribution: 'Tanzil & Tafsir Center · Verified',
      direction: 'rtl',
      verses: [
        {
          num: '1',
          original: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
          translation: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
        },
        {
          num: '2',
          original: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
          translation: 'All praise is due to Allah, Lord of the worlds.',
        },
        {
          num: '3',
          original: 'الرَّحْمَٰنِ الرَّحِيمِ',
          translation: 'The Entirely Merciful, the Especially Merciful.',
        },
        {
          num: '4',
          original: 'مَالِكِ يَوْمِ الدِّينِ',
          translation: 'Sovereign of the Day of Recompense.',
        },
      ],
    },
    {
      id: 'isl-ikhlas',
      label: '112. Al-Ikhlas',
      title: 'Surah 112 · Al-Ikhlas (The Sincerity)',
      subtitle: 'Meccan · Complete Surah (Verses 1–4)',
      sourceAttribution: 'Tanzil & Tafsir Center · Verified',
      direction: 'rtl',
      verses: [
        {
          num: '1',
          original: 'قُلْ هُوَ اللَّهُ أَحَدٌ',
          translation: 'Say, "He is Allah, [who is] One,',
        },
        {
          num: '2',
          original: 'اللَّهُ الصَّمَدُ',
          translation: 'Allah, the Eternal Refuge.',
        },
        {
          num: '3',
          original: 'لَمْ يَلِدْ وَلَمْ يُولَدْ',
          translation: 'He neither begets nor is born,',
        },
        {
          num: '4',
          original: 'وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ',
          translation: 'Nor is there to Him any equivalent."',
        },
      ],
    },
  ],

  hinduism: [
    {
      id: 'hin-gita-2',
      label: 'Gita 2:47–48',
      title: 'Shrimad Bhagavad Gita · Chapter 2',
      subtitle: 'Sankhya Yoga · Verses 47–48',
      sourceAttribution: 'VedicScriptures · Public Domain',
      direction: 'ltr',
      verses: [
        {
          num: '2.47',
          original: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन । मा कर्मफलहेतुर्भूर्मा ते सङ्गोऽस्त्वकर्मणि ॥',
          translation:
            'You have a right to perform your prescribed duties, but you are not entitled to the fruits of your actions. Never consider yourself to be the cause of the results, nor be attached to inaction.',
        },
        {
          num: '2.48',
          original: 'योगस्थः कुरु कर्माणि सङ्गं त्यक्त्वा धनञ्जय । सिद्ध्यसिद्ध्योः समो भूत्वा समत्वं योग उच्यते ॥',
          translation:
            'Perform your duty equipoised, abandoning all attachment to success or failure. Such equanimity is called Yoga.',
        },
      ],
    },
    {
      id: 'hin-rigveda',
      label: 'Rigveda 10.90',
      title: 'Rigveda 10.90 · Purusha Suktam',
      subtitle: 'Vedic Sanskrit · Opening Verse',
      sourceAttribution: 'Vedic Heritage Archive · Public Domain',
      direction: 'ltr',
      verses: [
        {
          num: '1',
          original: 'सहस्रशीर्षा पुरुषः सहस्राक्षः सहस्रपात् । स भूमिं विश्वतो वृत्वात्यतिष्ठद्दशाङ्गुलम् ॥',
          translation:
            'The Cosmic Being has a thousand heads, a thousand eyes, and a thousand feet; pervading the earth on all sides, He extends beyond it by ten fingers’ breadth.',
        },
      ],
    },
  ],

  buddhism: [
    {
      id: 'bud-dhp-1',
      label: 'Dhammapada 1–2',
      title: 'Dhammapada · Yamakavagga (Twin Verses)',
      subtitle: 'Pali Canon · Khuddaka Nikaya',
      sourceAttribution: 'SuttaCentral · CC0 Public Domain',
      direction: 'ltr',
      verses: [
        {
          num: '1',
          original: 'Manopubbaṅgamā dhammā, manoseṭṭhā manomayā.',
          translation:
            'Mind precedes all mental states. Mind is their chief; they are all mind-wrought. If with an impure mind a person speaks or acts, suffering follows them like the wheel that follows the foot of the ox.',
        },
        {
          num: '2',
          original: 'Manasā ce pasannena, bhāsati vā karoti vā.',
          translation:
            'Mind precedes all mental states. Mind is their chief; they are all mind-wrought. If with a pure mind a person speaks or acts, happiness follows them like their never-departing shadow.',
        },
      ],
    },
    {
      id: 'bud-metta',
      label: 'Metta Sutta',
      title: 'Karaniya Metta Sutta · Loving-Kindness',
      subtitle: 'Sutta Nipata 1.8',
      sourceAttribution: 'SuttaCentral · CC0 Public Domain',
      direction: 'ltr',
      verses: [
        {
          num: '1',
          original: 'Sukhino vā khemino hontu, sabbe sattā bhavantu sukhitattā.',
          translation:
            'May all beings be happy and secure; may all beings have happy minds. Whatever living beings there may be, weak or strong, without exception — may all beings be happy.',
        },
      ],
    },
  ],

  sikhism: [
    {
      id: 'sik-mool',
      label: 'Ang 1 · Mool Mantar',
      title: 'Sri Guru Granth Sahib Ji · Ang 1',
      subtitle: 'Japji Sahib · Mool Mantar & Pauri 1',
      sourceAttribution: 'BaniDB / Sri Granth · Verified',
      direction: 'ltr',
      verses: [
        {
          num: '1',
          original: 'ੴ ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ ਅਕਾਲ ਮੂਰਤਿ ਅਜੂਨੀ ਸੈਭੰ ਗੁਰ ਪ੍ਰਸਾਦਿ ॥',
          translation:
            'One Universal Creator God. The Name Is Truth. Creative Being Personified. No Fear. No Hatred. Image Of The Undying, Beyond Birth, Self-Existent. By Guru’s Grace.',
        },
        {
          num: '2',
          original: 'ਆਦਿ ਸਚੁ ਜੁਗਾਦਿ ਸਚੁ ॥ ਹੈ ਭੀ ਸਚੁ ਨਾਨਕ ਹੋਸੀ ਭੀ ਸਚੁ ॥੧॥',
          translation:
            'True In The Primal Beginning. True Throughout The Ages. True Here And Now. O Nanak, Forever And Ever True.',
        },
      ],
    },
  ],

  jainism: [
    {
      id: 'jai-navkar',
      label: 'Navkar Mantra',
      title: 'Namokar (Navkar) Mahamantra',
      subtitle: 'Prakrit · Foundational Jain Invocation',
      sourceAttribution: 'Jain Heritage Archive · Public Domain',
      direction: 'ltr',
      verses: [
        {
          num: '1–5',
          original: 'णमो अरिहंताणं । णमो सिद्धाणं । णमो आइरियाणं । णमो उवज्झायाणं । णमो लोए सव्वसाहूणं ॥',
          translation:
            'I bow to the Arihants (liberated souls). I bow to the Siddhas. I bow to the Acharyas (spiritual preceptors). I bow to the Upadhyayas (teachers). I bow to all Sadhus (monastics) in the universe.',
        },
      ],
    },
    {
      id: 'jai-tattvartha',
      label: 'Tattvartha 1.1',
      title: 'Tattvartha Sutra · Chapter 1',
      subtitle: 'Acharya Umasvati · Moksha Shastra',
      sourceAttribution: 'Wikisource · Public Domain',
      direction: 'ltr',
      verses: [
        {
          num: '1.1',
          original: 'सम्यग्दर्शनज्ञानचारित्राणि मोक्षमार्गः ॥',
          translation:
            'Right faith (perception), right knowledge, and right conduct together constitute the path to liberation.',
        },
      ],
    },
  ],

  christianity: [
    {
      id: 'chr-psalm23',
      label: 'Psalm 23',
      title: 'Book of Psalms · Psalm 23',
      subtitle: 'King James Version (Public Domain)',
      sourceAttribution: 'KJV · Public Domain',
      direction: 'ltr',
      verses: [
        {
          num: '1',
          translation: 'The LORD is my shepherd; I shall not want.',
        },
        {
          num: '2',
          translation:
            'He maketh me to lie down in green pastures: he leadeth me beside the still waters.',
        },
        {
          num: '3',
          translation:
            'He restoreth my soul: he leadeth me in the paths of righteousness for his name’s sake.',
        },
      ],
    },
    {
      id: 'chr-john3',
      label: 'John 3:16–17',
      title: 'Gospel According to John · Chapter 3',
      subtitle: 'King James Version (Public Domain)',
      sourceAttribution: 'KJV · Public Domain',
      direction: 'ltr',
      verses: [
        {
          num: '16',
          translation:
            'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
        },
        {
          num: '17',
          translation:
            'For God sent not his Son into the world to condemn the world; but that the world through him might be saved.',
        },
      ],
    },
  ],

  judaism: [
    {
      id: 'jud-genesis1',
      label: 'Genesis 1:1–3',
      title: 'Torah · Bereshit (Genesis) 1',
      subtitle: 'Hebrew Masoretic & English',
      sourceAttribution: 'Sefaria · Public Domain',
      direction: 'rtl',
      verses: [
        {
          num: '1',
          original: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ',
          translation: 'In the beginning God created the heaven and the earth.',
        },
        {
          num: '3',
          original: 'וַיֹּאמֶר אֱלֹהִים יְהִי אוֹר וַיְהִי־אוֹר',
          translation: 'And God said, "Let there be light," and there was light.',
        },
      ],
    },
    {
      id: 'jud-shema',
      label: 'Deut 6:4',
      title: 'Torah · Devarim (Deuteronomy) 6:4',
      subtitle: 'Shema Yisrael',
      sourceAttribution: 'Sefaria · Public Domain',
      direction: 'rtl',
      verses: [
        {
          num: '4',
          original: 'שְׁמַע יִשְׂרָאֵל יְהוָה אֱלֹהֵינוּ יְהוָה אֶחָד',
          translation: 'Hear, O Israel: The LORD our God, the LORD is one.',
        },
      ],
    },
  ],
};
