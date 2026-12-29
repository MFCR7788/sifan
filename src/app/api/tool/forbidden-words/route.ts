import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api-auth';
import { FORBIDDEN_WORDS_LIBRARY as forbiddenWordsLibrary } from '@/lib/forbidden-words';


export async function POST(request: NextRequest) {

	const guard = await requireUser(request);
	if (!guard.ok) return guard.response;
  try {
    const { text, platform, mode } = await request.json();

    if (!text || !platform || !mode) {
      return NextResponse.json(
        { error: '参数不完整' },
        { status: 400 }
      );
    }

    // 获取对应平台的违禁词库
    const platformLibrary = forbiddenWordsLibrary[platform as keyof typeof forbiddenWordsLibrary] || forbiddenWordsLibrary['公众号'];

    // 查找文本中的违禁词
    const foundWords: Record<string, string[]> = {};
    const allWords = new Set<string>();

    for (const [category, words] of Object.entries(platformLibrary)) {
      const foundInCategory: string[] = [];

      for (const word of words) {
        if (text.includes(word)) {
          foundInCategory.push(word);
          allWords.add(word);
        }
      }

      if (foundInCategory.length > 0) {
        foundWords[category] = foundInCategory;
      }
    }

    return NextResponse.json({
      success: true,
      totalFound: allWords.size,
      foundWords,
      message: `检测到 ${allWords.size} 个违禁词`,
    });
  } catch (error) {
    console.error('违禁词查询失败:', error);
    return NextResponse.json(
      { error: '查询失败' },
      { status: 500 }
    );
  }
}
