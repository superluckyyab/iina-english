// Private to the optional FFmpeg 63 helper. Never load these libraries into IINA.
#include "Frame.h"
#include <libavformat/avformat.h>
#include <libavcodec/avcodec.h>
#include <libswscale/swscale.h>
#include <math.h>

CGImageRef copyHostFrame(const char *path,double seconds) {
  if (!path || path[0]!='/' || !isfinite(seconds) || seconds<0) return NULL;
  AVDictionary *options=NULL;
  AVFormatContext *input=NULL;
  AVCodecContext *decoder=NULL;
  AVPacket *packet=av_packet_alloc();
  AVFrame *frame=av_frame_alloc();
  struct SwsContext *convert=NULL;
  CGImageRef result=NULL;
  av_dict_set(&options,"protocol_whitelist","file",0);
  av_dict_set(&options,"format_whitelist","matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,avi,mpegts",0);
  if (!packet || !frame || avformat_open_input(&input,path,NULL,&options)<0 ||
      avformat_find_stream_info(input,NULL)<0) goto finish;
  const AVCodec *codec=NULL;
  int index=av_find_best_stream(input,AVMEDIA_TYPE_VIDEO,-1,-1,&codec,0);
  if (index<0 || !codec) goto finish;
  AVStream *stream=input->streams[index];
  decoder=avcodec_alloc_context3(codec);
  if (!decoder || avcodec_parameters_to_context(decoder,stream->codecpar)<0 ||
      avcodec_open2(decoder,codec,NULL)<0) goto finish;
  double unit=av_q2d(stream->time_base);
  double offset=input->start_time==AV_NOPTS_VALUE?0:input->start_time/1e6;
  int64_t target=llround((seconds+offset)/unit);
  if (av_seek_frame(input,index,target,AVSEEK_FLAG_BACKWARD)<0 && seconds>0.1) goto finish;
  for (;;) {
    int eof=av_read_frame(input,packet)<0;
    if (!eof && packet->stream_index!=index) {av_packet_unref(packet);continue;}
    int sent=avcodec_send_packet(decoder,eof?NULL:packet);
    av_packet_unref(packet);
    if (sent<0) break;
    while (avcodec_receive_frame(decoder,frame)==0) {
      int64_t pts=frame->best_effort_timestamp;
      if (pts!=AV_NOPTS_VALUE && pts+FFMAX(1,frame->duration)<=target) continue;
      int w=frame->width,h=frame->height;
      if(w<1 || h<1 || w>16384 || h>16384) goto finish;
      convert=sws_getContext(w,h,frame->format,w,h,AV_PIX_FMT_RGBA,SWS_BILINEAR,NULL,NULL,NULL);
      if(!convert) goto finish;
      CGColorSpaceRef rgb=CGColorSpaceCreateDeviceRGB();
      CGContextRef ctx=CGBitmapContextCreate(NULL,w,h,8,0,rgb,kCGImageAlphaNoneSkipLast);
      CGColorSpaceRelease(rgb);
      if(!ctx) goto finish;
      uint8_t *pixels[4]={CGBitmapContextGetData(ctx)};
      int stride[4]={(int)CGBitmapContextGetBytesPerRow(ctx)};
      if(sws_scale(convert,(const uint8_t *const *)frame->data,frame->linesize,0,h,pixels,stride)==h)
        result=CGBitmapContextCreateImage(ctx);
      CGContextRelease(ctx);
      goto finish;
    }
    if(eof)break;
  }
finish:
  sws_freeContext(convert);
  av_frame_free(&frame);
  av_packet_free(&packet);
  avcodec_free_context(&decoder);
  avformat_close_input(&input);
  av_dict_free(&options);
  return result;
}
