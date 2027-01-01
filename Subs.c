#include <libavcodec/avcodec.h>
typedef struct SwrContext SwrContext;
int swr_alloc_set_opts2(SwrContext**,const AVChannelLayout*,enum AVSampleFormat,int,const AVChannelLayout*,enum AVSampleFormat,int,int,void*);
int swr_init(SwrContext*);void swr_free(SwrContext**);
int swr_convert(SwrContext*,uint8_t**,int,const uint8_t**,int);
// Read only the selected local subtitle stream using the host's FFmpeg ABI.
#include <libavformat/avformat.h>
#include <libproc.h>
#include <dlfcn.h>
#include <unistd.h>
#include <libgen.h>
#define GET(fn) __typeof__(&fn) p_##fn=dlsym(lib,#fn); if(!p_##fn){fprintf(stderr,"%s",#fn);return 3;}
int main(int argc,char**argv){
 if((argc!=4&&argc!=5)||argv[1][0]!='/')return 2;
 char app[PROC_PIDPATHINFO_MAXSIZE],path[8192];
 if(!proc_pidpath(getppid(),app,sizeof app))return 2;
 snprintf(path,sizeof path,"%s/../Frameworks/libavformat.63.dylib",dirname(app));
 void *lib=dlopen(path,RTLD_NOW|RTLD_LOCAL);
 if(!lib){fprintf(stderr,"%s",dlerror());return 8;}
 GET(avformat_open_input); GET(avformat_find_stream_info); GET(av_read_frame); GET(av_packet_alloc); GET(av_packet_unref); GET(av_dict_set);
 AVFormatContext *ctx=NULL;
 AVDictionary *opts=NULL;
 p_av_dict_set(&opts,"protocol_whitelist","file",0);
 p_av_dict_set(&opts,"format_whitelist","matroska,webm,mov,mp4,m4a,3gp,3g2,mj2",0);
 if(p_avformat_open_input(&ctx,argv[1],NULL,&opts)<0||p_avformat_find_stream_info(ctx,NULL)<0)return 4;
 int n=atoi(argv[2]);
 if(n<0||n>=ctx->nb_streams)return 5;
 AVStream *st=ctx->streams[n];int codec=st->codecpar->codec_id;
#include "Energy.h"
 if(codec!=AV_CODEC_ID_SUBRIP&&codec!=AV_CODEC_ID_ASS&&codec!=AV_CODEC_ID_MOV_TEXT&&codec!=AV_CODEC_ID_WEBVTT)return 6;
 FILE *out=fopen(argv[3],"wx");if(!out)return 7;
 AVPacket *p=p_av_packet_alloc();
 while(p_av_read_frame(ctx,p)>=0){
 if(p->stream_index==n&&p->pts!=AV_NOPTS_VALUE&&p->size>0&&p->duration>0){
 double unit=av_q2d(st->time_base),a=p->pts*unit-(ctx->start_time==AV_NOPTS_VALUE?0:ctx->start_time/1e6);
 char *s=(char*)p->data;int len=p->size;
 if(codec==AV_CODEC_ID_MOV_TEXT&&len>=2){int l=p->data[0]*256+p->data[1];s+=2;len=FFMIN(l,len-2);}
 if(codec==AV_CODEC_ID_ASS)for(int i=0;i<8&&len;i++){while(len&&*s!=','){s++;len--;}if(len){s++;len--;}}
 if(len)fprintf(out,"%.4f --> %.4f\n%.*s\n\n",a,a+p->duration*unit,len,s);
 }
 p_av_packet_unref(p);
 }
 return fclose(out);
}
