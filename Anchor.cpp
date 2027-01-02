#include "whisper.h"
#include <vector>
#include <string>
#include <cmath>
#include <cstdio>
#include <algorithm>
extern "C" {
#include <libavformat/avformat.h>
#include <libavcodec/avcodec.h>
struct SwrContext;
int swr_alloc_set_opts2(SwrContext**, const AVChannelLayout*,AVSampleFormat,int,const AVChannelLayout*,AVSampleFormat,int,int,void*);
int swr_init(SwrContext*);
int swr_convert(SwrContext*,uint8_t**,int,const uint8_t**,int);
}
// Each process reads only the requested interval and exits. PCM stays in memory.
int main(int argc,char** v){
 whisper_log_set([](enum ggml_log_level,const char*,void*){},nullptr);
 if(argc!=7||v[1][0]!='/')return 2;
 int stream=atoi(v[2]);double start=atof(v[3]),end=atof(v[4]);
 if(!(start>=0&&end>start&&end-start<=29))return 2;
 AVFormatContext* in=nullptr;AVDictionary* opt=nullptr;
 av_dict_set(&opt,"protocol_whitelist","file",0);
 av_dict_set(&opt,"format_whitelist","matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,avi,mpegts",0);
 if(avformat_open_input(&in,v[1],nullptr,&opt)<0||avformat_find_stream_info(in,nullptr)<0||stream<0||stream>=in->nb_streams)return 3;
 auto st=in->streams[stream];auto par=st->codecpar;
 if(par->codec_type!=AVMEDIA_TYPE_AUDIO)return 4;
 auto codec=avcodec_find_decoder(par->codec_id);if(!codec)return 4;
 auto dec=avcodec_alloc_context3(codec);
 if(!dec||avcodec_parameters_to_context(dec,par)<0||avcodec_open2(dec,codec,nullptr)<0)return 5;
 double base=in->start_time==AV_NOPTS_VALUE?0:in->start_time/1e6,unit=av_q2d(st->time_base);
 if(start>.1&&av_seek_frame(in,stream,(start+base)/unit,AVSEEK_FLAG_BACKWARD)<0)return 6;
 auto pkt=av_packet_alloc();auto frame=av_frame_alloc();SwrContext* swr=nullptr;
 AVChannelLayout mono=AV_CHANNEL_LAYOUT_MONO;
 std::vector<float> audio(ceil((end-start)*16000)),buf(65536);
 bool done=false;
 while(!done&&av_read_frame(in,pkt)>=0){
  if(pkt->stream_index==stream&&avcodec_send_packet(dec,pkt)>=0){
   while(avcodec_receive_frame(dec,frame)==0){
    if(frame->best_effort_timestamp==AV_NOPTS_VALUE)continue;
    double pos=frame->best_effort_timestamp*unit-base;
    if(pos>=end){done=true;break;}
    if(!swr&&(swr_alloc_set_opts2(&swr,&mono,AV_SAMPLE_FMT_FLT,16000,&frame->ch_layout,(AVSampleFormat)frame->format,frame->sample_rate,0,nullptr)<0||swr_init(swr)<0))return 7;
    uint8_t* dest=(uint8_t*)buf.data();
    int count=swr_convert(swr,&dest,buf.size(),(const uint8_t**)frame->extended_data,frame->nb_samples);
    int off=round((pos-start)*16000);
    for(int i=0;i<count;i++)if(i+off>=0&&i+off<audio.size())audio[i+off]=buf[i];
   }
  }
  av_packet_unref(pkt);
 }
 FILE *out=stdout;
 auto cp=whisper_context_default_params();cp.use_gpu=false;
 auto ctx=whisper_init_from_file_with_params(v[6],cp);if(!ctx)return 9;
 auto p=whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
 p.n_threads=4;p.language=v[5];p.translate=false;p.no_context=true;p.print_progress=false;p.print_realtime=false;p.print_timestamps=false;p.single_segment=false;p.token_timestamps=true;p.greedy.best_of=1;p.temperature_inc=0;
 if(whisper_full(ctx,p,audio.data(),audio.size())!=0)return 10;
 for(int i=0;i<whisper_full_n_segments(ctx);i++){
  for(int j=0;j<whisper_full_n_tokens(ctx,i);j++){
   auto tok=whisper_full_get_token_data(ctx,i,j);
   if(tok.id>=whisper_token_eot(ctx)||tok.t0<0)continue;
   fprintf(out,"%.3f\t%s\n",start+tok.t0*.01,whisper_full_get_token_text(ctx,i,j));
  }
 }
 fflush(out);whisper_free(ctx);
}
