import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const text = searchParams.get('text');
    const voiceId = searchParams.get('voiceId') || 'en-US-charles';

    if (!text) {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }

    const murfApiKey = process.env.MURF_API_KEY;
    if (!murfApiKey) {
      console.error('MURF_API_KEY is not set');
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const response = await fetch('https://global.api.murf.ai/v1/speech/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': murfApiKey,
        'Accept': 'audio/mpeg, application/json, */*'
      },
      body: JSON.stringify({
        voiceId: voiceId,
        model: 'FALCON',
        style: 'Conversational',
        text: text,
        rate: 0,
        pitch: 0,
        sampleRate: 48000,
        format: 'MP3',
        channelType: 'MONO',
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Murf API error:', errorText);
      return NextResponse.json({ error: 'Failed to generate speech' }, { status: response.status });
    }

    const contentType = response.headers.get('content-type');
    
    if (contentType?.includes('application/json')) {
        const json = await response.json();
        if (json.audioFile) {
            const audioResponse = await fetch(json.audioFile);
            return new NextResponse(audioResponse.body, {
              headers: {
                'Content-Type': 'audio/mpeg',
              },
            });
        }
        return NextResponse.json(json);
    }

    // Return the chunked audio stream directly to the client
    return new NextResponse(response.body, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Transfer-Encoding': 'chunked'
      },
    });

  } catch (error) {
    console.error('TTS error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
