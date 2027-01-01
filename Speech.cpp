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
 if(argc!=8||v[1][0]!='/')return 2;
 int stream=atoi(v[2]);double start=atof(v[3]),end=atof(v[4]);
 if(!(start>=0&&end>start&&end-start<=12))return 2;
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
 FILE *out=fopen(v[7],"wx");if(!out)return 8;
 int first=-1,last=-1;
 for(int i=0;i<audio.size();i+=320){
  float energy=0;for(int j=i;j<std::min(i+320,(int)audio.size());j++)energy+=audio[j]*audio[j];
  if(energy>.009){if(first<0)first=i;last=i;}
  if(last>=0&&i-last>=6400&&last-first>3200)break;
 }
 if(first<0||last-first<1600)return 0;
 double a=std::max(0,first-1600)/16000.,b=std::min((int)audio.size(),last+3200)/16000.;
 auto cp=whisper_context_default_params();cp.use_gpu=false;
 auto ctx=whisper_init_from_file_with_params(v[6],cp);if(!ctx)return 9;
 auto p=whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
 p.n_threads=4;p.language=v[5];p.translate=false;p.no_context=true;p.print_progress=false;p.print_realtime=false;p.print_timestamps=false;p.single_segment=true;p.greedy.best_of=1;p.temperature_inc=0;
 audio.resize(std::max(17600,(int)(b*16000)),0);
 if(whisper_full(ctx,p,audio.data(),audio.size())!=0)return 10;
 fprintf(out,"%.3f\n%.3f\n",start+a,start+b);
 for(int i=0;i<whisper_full_n_segments(ctx);i++)fputs(whisper_full_get_segment_text(ctx,i),out);
 fclose(out);whisper_free(ctx);
}
